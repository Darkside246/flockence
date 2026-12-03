"""Flockence Blink sidecar.

Local-only HTTP service wrapping blinkpy (unofficial Blink API). The Flockence
Next.js app calls this behind its own login; it must never be exposed publicly.

Run:  .venv/Scripts/python -m uvicorn app:app --host 127.0.0.1 --port 8765
Env:  BLINK_SIDECAR_TOKEN (required), BLINK_IMPERSONATE (optional), FFMPEG_PATH (optional), BLINK_DATA_DIR (optional)
"""
import hashlib
import asyncio
from collections import OrderedDict
import csv
from datetime import datetime, timedelta, timezone
import io
import json
import logging
import os
import re
import shutil
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from blinkpy import api as blink_api
from blinkpy.auth import Auth, BlinkTwoFARequiredError
from blinkpy.blinkpy import Blink
from blinkpy.livestream import BlinkLiveStream
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel

import rtsp
from blink_controls import BlinkChange, change_setting, night_mode, readings
from clip_archive import ClipArchive, configured_archive
from cloud_clips import cloud_clips, media_path, thumbnail_path
from immi import extract_transport_stream_packets, patch_liveview_auth_header
from settings import RECORDINGS_DIR
from settings import DATA_DIR, FFMPEG, LIVE_DIR, MIN_TOKEN_LENGTH, TOKEN, client_allowed, credentials_encrypted, open_credentials, require_token, seal_credentials, slug as _slug
from transport import DEFAULT_IMPERSONATE, CurlCffiAiohttpAdapter
from video_sample import sample_live_playlist
from clip_frames import MAX_CLIP_BYTES, blink_path, clip_frames, local_clip
import tempfile

log = logging.getLogger("flockence.blink")

CRED_FILE = DATA_DIR / "credentials.json"
LIVE_MAX_SECONDS = int(os.environ.get("BLINK_LIVE_MAX_SECONDS", "300"))  # protect battery
RTSP_LIVE_MAX_SECONDS = int(os.environ.get("RTSP_LIVE_MAX_SECONDS", "3600"))
BLINK_IMPERSONATE = os.environ.get("BLINK_IMPERSONATE", DEFAULT_IMPERSONATE).strip() or DEFAULT_IMPERSONATE


class State:
    session: CurlCffiAiohttpAdapter | None = None
    blink: Blink | None = None
    pending_2fa = False
    lives: dict[str, "Live"] = {}


state = State()
archive_storage = ClipArchive(DATA_DIR / "archives", set())
reading_lock = asyncio.Lock()
live_operation_lock = asyncio.Lock()
last_temperature_sample = None


class Live:
    def __init__(self, stream, proc, started, log_path: Path, feed_task=None):
        self.stream, self.proc, self.started, self.log_path = stream, proc, started, log_path
        self.feed_task = feed_task


def _ffmpeg_log_tail(path: Path, limit: int = 4000) -> str:
    """Return a small FFmpeg diagnostic tail with URLs redacted."""
    try:
        content = path.read_text(encoding="utf-8", errors="replace")[-limit:]
    except OSError:
        return "(FFmpeg produced no readable diagnostic log)"
    # FFmpeg may print an input URL. Do not leak RTSP credentials or stream URLs.
    return re.sub(
        r"(?i)\b([a-z][a-z0-9+.-]*://)\S+",
        r"\1[redacted]",
        content,
    ).strip() or "(FFmpeg produced no diagnostic output)"


async def _save_credentials():
    """Persist tokens only; never the account password. Encrypted when BLINK_CREDENTIALS_KEY is set."""
    attrs = dict(state.blink.auth.login_attributes)
    attrs.pop("password", None)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = CRED_FILE.with_suffix(".tmp")
    tmp.write_text(seal_credentials(attrs))
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    tmp.replace(CRED_FILE)
    if not credentials_encrypted():
        log.warning("The Blink login is saved WITHOUT encryption; set BLINK_CREDENTIALS_KEY to encrypt it")


async def _try_resume():
    if not CRED_FILE.exists():
        return
    try:
        attrs, was_plain = open_credentials(CRED_FILE.read_text())
        blink = Blink(session=state.session)
        blink.auth = Auth(attrs, no_prompt=True, session=state.session)
        if await blink.start():
            state.blink = blink
            log.info("Resumed Blink session")
            if was_plain and credentials_encrypted():
                await _save_credentials()
                log.info("Rewrote the saved Blink login encrypted")
    except Exception:
        log.exception("Could not resume saved Blink session; log in again")


async def archive_loop(archive):
    while True:
        try:
            if state.blink and state.blink.available and state.session:
                await archive.sync(state.blink, state.session)
            else:
                archive.prune(datetime.now(timezone.utc))
        except Exception as exc:
            log.warning("Blink archive sync interrupted (%s)", type(exc).__name__)
        await asyncio.sleep(300)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if not TOKEN:
        raise RuntimeError("BLINK_SIDECAR_TOKEN must be set")
    if len(TOKEN) < MIN_TOKEN_LENGTH:
        log.error("BLINK_SIDECAR_TOKEN is shorter than %d characters; replace it with a long random value", MIN_TOKEN_LENGTH)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    has_encryption = credentials_encrypted()
    if os.environ.get("BLINK_REQUIRE_ENCRYPTION") == "1" and not has_encryption:
        raise RuntimeError("A farm camera service requires BLINK_CREDENTIALS_KEY")
    if has_encryption:
        rtsp.protect_saved_addresses()
    # One persistent session covers OAuth, MFA, token refresh and camera calls.
    # Recreating it between steps would lose the cookies/session state Blink expects.
    state.session = CurlCffiAiohttpAdapter(impersonate=BLINK_IMPERSONATE)
    await _try_resume()
    supervisor = asyncio.create_task(rtsp.supervise())
    archive = None
    try:
        archive = configured_archive(archive_storage.root)
    except (ValueError, TypeError):
        log.warning("Blink archive configuration is invalid. Automatic copying is disabled.")
    archiver = asyncio.create_task(archive_loop(archive)) if archive else None
    try:
        yield
    finally:
        tasks = [supervisor] + ([archiver] if archiver else [])
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await rtsp.shutdown()
        for name in list(state.lives):
            await _stop_live(name)
        if state.session is not None:
            await state.session.close()
            state.session = None


app = FastAPI(title="Flockence camera sidecar", lifespan=lifespan, dependencies=[Depends(require_token)],
              docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def only_this_machine(request, call_next):
    # Refused before the token is even looked at: the sidecar is never a public service.
    if not client_allowed(request.client.host if request.client else None):
        return JSONResponse({"detail": "Forbidden"}, status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response
app.include_router(rtsp.router)


def _blink() -> Blink:
    if not state.blink or not state.blink.available:
        raise HTTPException(409, "Blink is not connected")
    return state.blink


def _camera(name: str):
    cams = _blink().cameras
    if name not in cams:
        raise HTTPException(404, "Unknown camera")
    return cams[name]


class Login(BaseModel):
    username: str
    password: str


class Verify(BaseModel):
    pin: str


@app.get("/status")
async def status():
    return {
        "connected": bool(state.blink and state.blink.available),
        "pending2fa": state.pending_2fa,
        "ffmpeg": bool(FFMPEG),
    }


@app.get("/blink/settings")
async def blink_settings(camera: str | None = None):
    blink = _blink()
    if camera is not None:
        return {"nightVision": await night_mode(_camera(camera))}
    return readings(blink)


@app.post("/blink/settings")
async def update_blink_settings(change: BlinkChange):
    return await change_setting(_blink(), change)


@app.post("/auth/login")
async def login(body: Login):
    if state.session is None:
        raise HTTPException(503, "Blink transport is not initialized")
    state.pending_2fa = False
    blink = Blink(session=state.session)
    blink.auth = Auth({"username": body.username, "password": body.password}, no_prompt=True, session=state.session)
    state.blink = blink
    global last_temperature_sample
    last_temperature_sample = None
    try:
        ok = await blink.start()
    except BlinkTwoFARequiredError:
        state.pending_2fa = True
        return {"connected": False, "pending2fa": True}
    if not ok:
        state.blink = None
        raise HTTPException(401, "Blink login failed")
    state.pending_2fa = False
    await _save_credentials()
    return {"connected": True, "pending2fa": False}


@app.post("/auth/verify")
async def verify(body: Verify):
    if not state.blink or not state.pending_2fa:
        raise HTTPException(409, "No login awaiting verification")

    blink = state.blink
    try:
        verified = await blink.send_2fa_code(body.pin.strip())
    except Exception:
        log.exception("Blink MFA completion raised an unexpected error")
        auth = blink.auth
        retryable = all(
            hasattr(auth, attr)
            for attr in ("_oauth_csrf_token", "_oauth_code_verifier")
        )
        if not retryable:
            # Blink consumed the MFA/PKCE state, so this login cannot be resumed.
            state.pending_2fa = False
            state.blink = None
        raise HTTPException(502, "Blink verification could not complete camera setup. Check the sidecar log and start a fresh login if the verification screen clears.")

    if not verified:
        auth = blink.auth
        retryable = all(
            hasattr(auth, attr)
            for attr in ("_oauth_csrf_token", "_oauth_code_verifier")
        )
        if not retryable:
            # MFA and token exchange completed, but post-auth account setup failed.
            # BlinkPy has discarded the one-time OAuth state; asking for the code
            # again cannot work. Return the UI to the normal login flow.
            state.pending_2fa = False
            state.blink = None
            raise HTTPException(
                502,
                "Blink accepted the verification step but could not finish account setup. Check DNS/connectivity, then connect again.",
            )
        raise HTTPException(401, "Blink did not accept the verification code. Check the code and try again.")

    state.pending_2fa = False
    await _save_credentials()
    return {"connected": True, "pending2fa": False}


@app.post("/auth/logout")
async def logout():
    for name in list(state.lives):
        await _stop_live(name)
    state.blink, state.pending_2fa = None, False
    global last_temperature_sample
    last_temperature_sample = None
    CRED_FILE.unlink(missing_ok=True)
    return {"connected": False}


@app.get("/cameras")
async def cameras():
    out = rtsp.listing()
    for c in out:
        c["live"] = c["name"] in state.lives
    if not (state.blink and state.blink.available):
        return out
    blink = state.blink
    for name, cam in blink.cameras.items():
        a = cam.attributes
        out.append({
            "name": name,
            "source": "blink",
            "deviceKey": hashlib.sha256(str(cam.camera_id).encode()).hexdigest() if getattr(cam, "camera_id", None) is not None else None,
            "type": a.get("type"),
            "battery": a.get("battery"),
            "temperature": a.get("temperature"),
            "armed": a.get("motion_enabled"),
            "motionDetected": a.get("motion_detected"),
            "live": name in state.lives,
        })
    return out


snapshot_cache: dict[str, tuple[str, float, bytes]] = {}
SNAPSHOT_KEEP_SECONDS = 300


@app.get("/cameras/{name}/snapshot")
async def snapshot(name: str, fresh: bool = False):
    """Latest thumbnail, or take a new picture (wakes the camera, uses battery)."""
    if rtsp.has(name):
        return Response(await rtsp.snapshot(name), media_type="image/jpeg", headers={"Cache-Control": "no-store"})
    cam = _camera(name)
    if fresh:
        await cam.snap_picture()
        await asyncio.sleep(3)
        await _blink().refresh(force=True)
    # The latest picture is kept until Blink reports a newer one (its thumbnail address changes) or for 5 minutes, so
    # every page and drop-down showing the camera does not fetch the same picture from Blink's cloud again.
    thumb = str(getattr(cam, "thumbnail", "") or "")
    kept = snapshot_cache.get(name)
    if not fresh and kept and thumb and kept[0] == thumb and time.monotonic() - kept[1] < SNAPSHOT_KEEP_SECONDS:
        return Response(kept[2], media_type="image/jpeg", headers={"Cache-Control": "no-store"})
    resp = await cam.get_media()
    if resp is None or resp.status != 200:
        raise HTTPException(502, "Blink returned no image")
    data = await resp.read()
    if thumb and len(data) <= 2 * 1024 * 1024:
        snapshot_cache[name] = (thumb, time.monotonic(), data)
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


last_record_request: dict[str, float] = {}
RECORD_GAP_SECONDS = 60


@app.post("/cameras/{name}/record")
async def record_clip(name: str):
    """Ask a Blink camera to record a clip now, the same as the record button in the Blink app (wakes the camera, uses
    battery). The clip lasts as long as the camera's own clip length set in the Blink app. Flockence collects it with the
    other Blink clips (clip_archive.py; the camera must be in BLINK_ARCHIVE_CAMERAS to be kept). At most one request per
    camera a minute, so a burst of triggers cannot drain the battery or upset Blink."""
    if rtsp.has(name):
        raise HTTPException(409, "This camera records continuously; use its saved recordings.")
    cam = _camera(name)
    now = time.monotonic()
    if now - last_record_request.get(name, -RECORD_GAP_SECONDS) < RECORD_GAP_SECONDS:
        raise HTTPException(429, "A recording was requested for this camera less than a minute ago.")
    last_record_request[name] = now
    try:
        response = await cam.record()
    except Exception as exc:  # blinkpy raises on network or auth failures
        raise HTTPException(502, "Blink did not start the recording.") from exc
    if response is None or (isinstance(response, dict) and response.get("code") not in (None, 0) and not response.get("id")):
        raise HTTPException(502, "Blink did not start the recording.")
    try:
        kept = configured_archive(archive_storage.root)
        archived = bool(kept and name in kept.cameras)
    except (ValueError, TypeError):
        archived = False
    return {"recording": True, "camera": name, "requestedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"), "archived": archived}


@app.get("/blink/temperature-sample")
async def temperature_sample():
    global last_temperature_sample
    async with reading_lock:
        blink = _blink()
        now = datetime.now(timezone.utc)
        if last_temperature_sample and now - last_temperature_sample[0] < timedelta(minutes=10):
            return last_temperature_sample[1]
        if not await blink.refresh() or state.blink is not blink:
            return {"observedAt": None, "cameras": []}
        sample = {
            "observedAt": datetime.now(timezone.utc).isoformat(),
            "cameras": [
                {"name": row["name"], "temperatureC": row["temperatureC"]} for row in readings(blink)["cameras"]
                if row["temperatureC"] is not None and -20 <= row["temperatureC"] <= 70
            ],
        }
        last_temperature_sample = (now, sample)
        return sample


@app.get("/archives")
async def archived_index(format: Literal["json", "csv"] = "json"):
    rows = archive_storage.rows()
    if format == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["id", "camera", "captured_at_utc", "bytes", "media"])
        for row in rows:
            name = row["camera"]
            if name.lstrip().startswith(("=", "+", "-", "@")) or name.startswith((chr(9), chr(13), chr(10))):
                name = "'" + name
            writer.writerow([row["id"], name, row["createdAt"], row["bytes"], row["media"]])
        body = output.getvalue()
        filename = "flockence-blink-archive.csv"
        media_type = "text/csv"
    else:
        body = json.dumps({"schemaVersion": 1, "clips": rows}, indent=2, ensure_ascii=False)
        filename = "flockence-blink-archive.json"
        media_type = "application/json"
    return Response(body, media_type=media_type, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@app.get("/archives/{clip_id}.mp4")
async def archived_clip(clip_id: str, download: bool = False):
    try:
        path = archive_storage.path(clip_id)
    except FileNotFoundError:
        raise HTTPException(404, "Archive clip not found.") from None
    return FileResponse(
        path, media_type="video/mp4",
        filename=path.name if download else None,
        content_disposition_type="attachment" if download else "inline",
    )


@app.get("/clips")
async def clips(camera: str | None = None, since: str | None = None, pages: int = 2, period: Literal["1", "7", "30"] | None = None):
    cutoff = time.time() - int(period or "7") * 86400
    if period is not None:
        since = time.strftime("%Y/%m/%d %H:%M", time.gmtime(cutoff))
    since = since or time.strftime("%Y/%m/%d %H:%M", time.localtime(cutoff))
    out = rtsp.clips(camera, cutoff)
    saved = archive_storage.rows(datetime.fromtimestamp(cutoff, timezone.utc))
    out.extend(clip for clip in saved[:300] if not camera or clip["camera"] == camera)
    if not (state.blink and state.blink.available) or (camera and rtsp.has(camera)):
        return out
    # Blink's current clip list (cloud_clips.py); the old one stopped receiving new clips on 23 November 2026.
    # Up to 10 pages, then the newest 300, so a busy month never hides the latest clips behind older ones.
    media = (await cloud_clips(state.blink, cutoff, pages=10))[:300]
    for m in media:
        if camera and m.get("device_name") != camera:
            continue
        out.append({
            "id": str(m.get("id")),
            "camera": m.get("device_name"),
            "createdAt": m.get("created_at"),
            "source": "blink",
            "media": m.get("media"),
            "thumbnail": m.get("thumbnail"),
        })
    return out


async def _fetch_blink_media(path: str) -> bytes:
    # Only a safe /api/ path on the signed-in Blink host (cloud_clips.media_path); never another host.
    if media_path(path) != path:
        raise HTTPException(400, "Invalid media path")
    resp = await _blink().do_http_get(path)
    if resp is None or resp.status != 200:
        # The status only: the path can carry a signed query string.
        log.warning("Blink media request answered %s", getattr(resp, "status", "nothing"))
        raise HTTPException(502, "Blink returned no media")
    return await resp.read()


@app.get("/media/clip")
async def media_clip(path: str):
    return Response(await _fetch_blink_media(path), media_type="video/mp4")


# Clip thumbnails, kept in memory (they never change): a Recordings page shows up to 300, and each used to be fetched
# from Blink again on every visit. About 300 small JPEGs at most.
thumb_cache: "OrderedDict[str, bytes]" = OrderedDict()
THUMB_CACHE_ENTRIES = 300


@app.get("/media/thumb")
async def media_thumb(path: str):
    p = thumbnail_path(path)
    data = thumb_cache.get(p)
    if data is None:
        data = await _fetch_blink_media(p)
        thumb_cache[p] = data
        while len(thumb_cache) > THUMB_CACHE_ENTRIES:
            thumb_cache.popitem(last=False)
    else:
        thumb_cache.move_to_end(p)
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


class ClipFramesRequest(BaseModel):
    source: Literal["blink", "rtsp", "archive"]
    media: str


@app.post("/clips/frames")
async def clip_frames_route(body: ClipFramesRequest):
    """Three frames (start, middle, end) from a saved clip, for Farm Vision's recording checks (clip_frames.py)."""
    if body.source == "blink":
        path = blink_path(body.media)
        if not path:
            raise HTTPException(400, "Invalid clip path")
        resp = await _blink().do_http_get(path)
        if resp is None or resp.status != 200:
            raise HTTPException(502, "Blink returned no clip")
        data = await resp.read()
        if not data or len(data) > MAX_CLIP_BYTES:
            raise HTTPException(502, "The clip is empty or too large")
        with tempfile.TemporaryDirectory() as tmp:
            clip = Path(tmp) / "clip.mp4"
            clip.write_bytes(data)
            frames = await clip_frames(FFMPEG, clip)
    else:
        clip = local_clip(body.source, body.media, RECORDINGS_DIR, archive_storage.path)
        if clip is None:
            raise HTTPException(404, "Clip not found")
        frames = await clip_frames(FFMPEG, clip)
    if not frames:
        raise HTTPException(502, "No usable frame could be taken from the clip")
    return {"frames": frames}


# ---- live view: Blink immis (blinkpy local TCP MPEG-TS) or RTSP -> ffmpeg -> HLS ----


def _blink_live_video_args() -> list[str]:
    """How Blink's live video is prepared for the browser.

    BLINK_LIVE_MODE=quality (default): re-encode at high quality (CRF 18, full resolution and frame rate, no
    low-latency shortcuts that cost detail) with a keyframe exactly every 2 s, so every HLS piece is the same
    length and playback is smooth. Uses more of the PC's processor.
    BLINK_LIVE_MODE=copy: pass Blink's own H.264 through untouched (the best the camera sends, almost no
    processor), but the pieces follow Blink's keyframes, which can make playback less even.
    """
    if os.environ.get("BLINK_LIVE_MODE", "quality").strip().lower() == "copy":
        return ["-c:v", "copy", "-c:a", "aac", "-b:a", "128k"]
    return [
        "-c:v", "libx264", "-preset", "faster", "-crf", "18", "-maxrate", "6M", "-bufsize", "12M",
        "-pix_fmt", "yuv420p", "-profile:v", "high",
        "-force_key_frames", "expr:gte(t,n_forced*1)", "-sc_threshold", "0",
        "-c:a", "aac", "-b:a", "128k",
    ]

async def _stop_live(name: str):
    live = state.lives.pop(name, None)
    if not live:
        return
    if live.proc.returncode is None:
        try:
            live.proc.terminate()
            await asyncio.wait_for(live.proc.wait(), timeout=5)
        except ProcessLookupError:
            pass
        except asyncio.TimeoutError:
            live.proc.kill()
            await live.proc.wait()
    if live.stream:
        try:
            live.stream.stop()
        except Exception:
            log.exception("Could not stop Blink stream for %s", name)
    if live.feed_task:
        if not live.feed_task.done():
            live.feed_task.cancel()
        await asyncio.gather(live.feed_task, return_exceptions=True)
    shutil.rmtree(LIVE_DIR / _slug(name), ignore_errors=True)


async def _recv_blink_packets(stream):
    """Forward complete, sync-aligned MPEG-TS packets to FFmpeg."""
    reader = stream.target_reader
    if reader is None:
        raise RuntimeError("Blink relay reader was not initialized")
    ts_buffer = bytearray()
    try:
        while not reader.at_eof():
            try:
                header = await reader.readexactly(9)
            except asyncio.IncompleteReadError as exc:
                if exc.partial:
                    log.warning("Blink relay closed during packet header (%d/9 bytes)", len(exc.partial))
                break

            message_type = header[0]

            # Audio-config is a fixed, self-contained 9-byte IMMI message.
            # It has no following payload-length/body pair.
            if message_type == 0x0C:
                continue

            payload_length = int.from_bytes(header[5:9], byteorder="big")
            if payload_length <= 0:
                continue
            if payload_length > 8 * 1024 * 1024:
                log.warning("Blink relay sent an implausible IMMI payload length: %d", payload_length)
                break

            try:
                payload = await reader.readexactly(payload_length)
            except asyncio.IncompleteReadError as exc:
                log.warning(
                    "Blink relay closed during packet payload (%d/%d bytes)",
                    len(exc.partial), payload_length,
                )
                break

            if message_type != 0:
                continue

            # Outdoor 4 2K IMMI payloads can begin/end part-way through a
            # 188-byte MPEG-TS packet. Buffer across IMMI messages and recover
            # packet boundaries instead of dropping chunks whose first byte
            # is not 0x47.
            video_data = extract_transport_stream_packets(ts_buffer, payload)
            if not video_data:
                continue

            for writer in tuple(stream.clients):
                if not writer.is_closing():
                    writer.write(video_data)
                    await writer.drain()
            await asyncio.sleep(0)
    except asyncio.CancelledError:
        raise
    except Exception:
        log.exception("Error while receiving Blink MPEG-TS packets")
    finally:
        writer = stream.target_writer
        if writer is not None and not writer.is_closing():
            writer.close()


async def _init_blink_stream(camera):
    """Create the Blink stream while preserving its one-time IMMI auth token."""
    response = await blink_api.request_camera_liveview(
        camera.sync.blink,
        camera.sync.network_id,
        camera.camera_id,
        camera_type=camera.camera_type,
    )
    if not isinstance(response, dict):
        raise HTTPException(502, "Blink returned an invalid Live View response.")
    server = response.get("server")
    if not isinstance(server, str) or not server.startswith("immis://"):
        # Say what Blink answered instead (never tokens or addresses): usually the camera is still busy with the
        # previous Live View, whose "done" call Blink throttled, or it is asleep/offline. 503 = worth asking again.
        scheme = server.split(":", 1)[0] if isinstance(server, str) and ":" in server else type(server).__name__
        log.warning("Blink Live View for %s returned no IMMI relay: server=%s code=%s message=%r keys=%s",
                    camera.name, scheme, response.get("code"), str(response.get("message", ""))[:160], sorted(response.keys())[:12])
        raise HTTPException(503, "Blink did not return a supported IMMI live-video endpoint.")

    # BlinkPy 0.25.9 discards this response field when init_livestream()
    # constructs BlinkLiveStream, then sends 64 zero bytes in its IMMI auth
    # header. Preserve the token and replace only that fixed header field.
    token = (
        response.get("liveview_token")
        or response.get("liveViewToken")
        or response.get("token")
    )
    stream = BlinkLiveStream(camera, response)
    original_get_auth_header = stream.get_auth_header
    stream.get_auth_header = lambda: patch_liveview_auth_header(
        original_get_auth_header(), token
    )
    if token:
        log.info("Blink Live View token received for %s", camera.name)
    else:
        log.warning("Blink Live View response did not include a session token for %s", camera.name)
    return stream


async def _start_blink_feed(stream, name: str):
    """Authenticate the Blink media relay and keep BlinkPy feeding local TCP."""
    relay_ready = asyncio.Event()
    original_auth = stream.auth

    async def auth_and_signal_ready():
        await original_auth()
        relay_ready.set()

    # This stream instance is private to one Live View request. Keep the
    # workaround scoped to it rather than patching BlinkPy globally.
    stream.auth = auth_and_signal_ready
    stream.recv = lambda: _recv_blink_packets(stream)
    task = asyncio.create_task(stream.feed(), name=f"blink-feed-{_slug(name)}")

    try:
        await asyncio.wait_for(relay_ready.wait(), timeout=15)
    except asyncio.TimeoutError:
        failure = None
        if task.done() and not task.cancelled():
            failure = task.exception()
        if failure:
            log.error(
                "Blink relay authentication failed for %s (%s): %s",
                name, type(failure).__name__, failure,
            )
            message = "Blink could not connect to the assigned live-video relay. The account is connected, but this relay refused or failed the connection."
            status_code = 502
        else:
            log.error("Blink relay authentication did not complete for %s within 15 seconds", name)
            message = "Blink's live-video relay did not connect within 15 seconds. Try Live View again."
            status_code = 504
        if not task.done():
            task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        stream.stop()
        raise HTTPException(status_code, message)

    log.info("Blink live-video relay connected for %s", name)
    return task


async def _reaper(name: str, live: Live, max_seconds: int):
    while name in state.lives and state.lives[name] is live:
        await asyncio.sleep(2)
        elapsed = time.time() - live.started
        if live.feed_task and live.feed_task.done():
            failure = None
            if not live.feed_task.cancelled():
                failure = live.feed_task.exception()
            log.error(
                "Blink live relay feed ended for %s after %.1fs%s",
                name, elapsed,
                f": {type(failure).__name__}: {failure}" if failure else " without an exception",
            )
            await _stop_live(name)
            return
        if live.proc.returncode is not None:
            detail = _ffmpeg_log_tail(live.log_path)
            log.error(
                "Live FFmpeg process for %s exited unexpectedly after %.1fs (exit=%s): %s",
                name, elapsed, live.proc.returncode, detail,
            )
            await _stop_live(name)
            return
        if elapsed > max_seconds:
            log.info("Live view reached its configured %.0fs limit for %s", max_seconds, name)
            await _stop_live(name)
            return


@app.post("/cameras/{name}/live/start")
async def live_start(name: str):
    async with live_operation_lock:
        return await _live_start(name)


async def _live_start(name: str):
    if not FFMPEG:
        raise HTTPException(501, "ffmpeg not found; set FFMPEG_PATH")
    is_rtsp = rtsp.has(name)
    max_seconds = RTSP_LIVE_MAX_SECONDS if is_rtsp else LIVE_MAX_SECONDS
    reply = {"playlist": f"/live/{_slug(name)}/index.m3u8", "expiresIn": max_seconds}
    existing = state.lives.get(name)
    if existing:
        playlist = LIVE_DIR / _slug(name) / "index.m3u8"
        if existing.proc.returncode is None and playlist.is_file() and playlist.stat().st_size:
            return reply
        await _stop_live(name)

    out = LIVE_DIR / _slug(name)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    log_path = out / "ffmpeg.log"
    stream = None
    feed_task = None

    # Preserve FFmpeg diagnostics locally instead of discarding stderr. URLs
    # are redacted before anything is written to the application log.
    try:
        with log_path.open("w", encoding="utf-8", errors="replace") as ffmpeg_log:
            if is_rtsp:
                proc = await rtsp.spawn_live(name, out, stderr=ffmpeg_log)
            else:
                # BlinkPy needs both start() and feed(): start() opens the
                # local TCP listener, while feed() authenticates to the IMMI
                # relay and forwards MPEG-TS packets to FFmpeg. A relay that
                # refuses the first connection (often Blink still closing the
                # previous Live View, whose "done" call it throttled) usually
                # accepts a fresh Live View request a few seconds later, so
                # that one case is retried once instead of failing the viewer.
                # Blink answering without a relay (503: usually still closing the previous Live View) is asked
                # again twice, 5 s apart, within the waking time the viewer already sees.
                relay_retries, busy_retries = 1, 2
                while True:
                    try:
                        stream = await _init_blink_stream(_camera(name))
                    except HTTPException as exc:
                        if exc.status_code != 503 or busy_retries == 0:
                            if exc.status_code == 503:
                                raise HTTPException(503, "Blink says this camera is still busy, asleep or offline. If you just closed a live view, wait a minute and try again; otherwise check the camera in the Blink app.") from None
                            raise
                        busy_retries -= 1
                        log.info("Asking Blink again for %s Live View in 5 s (%d tries left)", name, busy_retries)
                        await asyncio.sleep(5)
                        continue
                    await stream.start(host="127.0.0.1")
                    try:
                        feed_task = await _start_blink_feed(stream, name)
                        break
                    except HTTPException as exc:
                        stream = None
                        if relay_retries == 0 or exc.status_code != 502:
                            raise
                        relay_retries -= 1
                        log.warning("Blink relay refused Live View for %s; asking Blink for a fresh relay in 3 s", name)
                        await asyncio.sleep(3)
                proc = await asyncio.create_subprocess_exec(
                    FFMPEG, "-loglevel", "warning", "-fflags", "+genpts+discardcorrupt", "-i", stream.url,
                    *_blink_live_video_args(),
                    "-f", "hls", "-hls_time", "1", "-hls_list_size", "10",
                    "-hls_flags", "delete_segments+omit_endlist+independent_segments", str(out / "index.m3u8"),
                    stdout=asyncio.subprocess.DEVNULL, stderr=ffmpeg_log,
                )
    except (Exception, asyncio.CancelledError):
        if feed_task and not feed_task.done():
            feed_task.cancel()
        if feed_task:
            await asyncio.gather(feed_task, return_exceptions=True)
        if stream:
            stream.stop()
        raise

    live = Live(stream, proc, time.time(), log_path, feed_task)
    state.lives[name] = live

    # Do not report success until FFmpeg has actually created the HLS playlist.
    # The browser previously received a successful start response and then
    # polled a permanently missing file while FFmpeg failures were hidden.
    playlist = out / "index.m3u8"
    deadline = asyncio.get_running_loop().time() + 20
    while asyncio.get_running_loop().time() < deadline:
        if feed_task and feed_task.done():
            failure = None
            if not feed_task.cancelled():
                failure = feed_task.exception()
            log.error(
                "Blink live relay stopped before producing video for %s%s",
                name,
                f": {type(failure).__name__}: {failure}" if failure else "",
            )
            await _stop_live(name)
            raise HTTPException(502, "Blink's video relay disconnected before it delivered a playable stream. Try Live View again.")
        if proc.returncode is not None:
            detail = _ffmpeg_log_tail(log_path)
            log.error(
                "FFmpeg exited before producing a live playlist for %s (exit=%s): %s",
                name, proc.returncode, detail,
            )
            await _stop_live(name)
            raise HTTPException(502, "The camera stream process exited before producing video. See the Blink sidecar console for sanitized FFmpeg diagnostics.")
        if playlist.is_file() and playlist.stat().st_size > 0:
            asyncio.create_task(_reaper(name, live, max_seconds))
            return reply
        await asyncio.sleep(0.25)

    detail = _ffmpeg_log_tail(log_path)
    log.error("FFmpeg did not produce a live playlist for %s within 20 seconds: %s", name, detail)
    await _stop_live(name)
    raise HTTPException(504, "The camera stream did not produce a video playlist within 20 seconds. See the Blink sidecar console for sanitized FFmpeg diagnostics.")


@app.post("/cameras/{name}/live/stop")
async def live_stop(name: str):
    async with live_operation_lock:
        await _stop_live(name)
    return {"live": False}


@app.post("/cameras/{name}/inspection-sample")
async def inspection_sample(name: str):
    if live_operation_lock.locked():
        raise HTTPException(409, "Another camera operation is in progress.")
    async with live_operation_lock:
        if not rtsp.has(name):
            _camera(name)
        playlist = LIVE_DIR / _slug(name) / "index.m3u8"
        existing = state.lives.get(name)
        if existing and (existing.proc.returncode is not None or not playlist.is_file()):
            raise HTTPException(409, "The current camera stream is not ready for sampling.")
        try:
            async with asyncio.timeout(54):
                if existing is None:
                    await _live_start(name)
                captured = datetime.now(timezone.utc)
                frames = await sample_live_playlist(playlist, FFMPEG, reuse_existing=existing is not None)
            if len(frames) != 3:
                raise HTTPException(502, "The live stream did not produce three usable frames.")
            return {"capturedAt": captured.isoformat(), "frames": frames}
        except TimeoutError:
            raise HTTPException(504, "The live camera sample timed out.")
        finally:
            if existing is None and name in state.lives:
                await _stop_live(name)


@app.get("/live/{slug}/{filename}")
async def live_file(slug: str, filename: str):
    if filename != Path(filename).name or slug != Path(slug).name:
        raise HTTPException(400, "Bad path")
    path = LIVE_DIR / slug / filename
    if not path.is_file():
        raise HTTPException(404, "Not ready")
    mt = "application/vnd.apple.mpegurl" if filename.endswith(".m3u8") else "video/mp2t"
    return FileResponse(path, media_type=mt, headers={"Cache-Control": "no-store"})
