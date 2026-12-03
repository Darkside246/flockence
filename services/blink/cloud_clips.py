"""Blink cloud clip list.

Since about 20:00 UTC on 23 November 2026, Blink's old clip list (GET /api/v1/accounts/{id}/media/changed, which
blinkpy 0.25.9 uses) returns no new clips, although the Blink app still shows them (blinkpy issues #1353 and #1354).
The current Blink app asks POST /api/v4/accounts/{id}/media instead, paged with a pagination key. This module asks that
list (as proposed in blinkpy PR #1339, not yet released) and falls back to the old list when v4 gives no usable
answer. Entries come back in the old shape (device_name, created_at, id, media and thumbnail as /api/ paths), so the
callers (/clips, the clip archive) are unchanged. Remove this once a blinkpy release carries the v4 list.
"""
from datetime import datetime, timezone
import logging
import re
from urllib.parse import urlencode, urlsplit

log = logging.getLogger(__name__)

# How many pages without a single video may be skipped in a row (the v4 list also holds entries without a clip).
MAX_EMPTY_PAGES = 10
# A media or thumbnail path on Blink's own host. A query string (signed links) is allowed; the host never is.
SAFE_MEDIA = re.compile(r"/api/[A-Za-z0-9_./~-]{1,400}(\?[A-Za-z0-9_.~=&%+-]{0,1000})?")


def blink_time(epoch):
    """The timestamp format Blink expects (as blinkpy's get_time): UTC, e.g. 2026-12-02T18:00:00+0000."""
    return datetime.fromtimestamp(epoch, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+0000")


def media_path(url):
    """The path (and query) of a Blink media URL, without its scheme or host; None if it is not a safe /api/ path.
    Callers always fetch it from the signed-in Blink host, so a link to anywhere else is dropped."""
    if not isinstance(url, str) or not url:
        return None
    parts = urlsplit(url)
    path = parts.path + ("?" + parts.query if parts.query else "")
    if parts.fragment or "//" in parts.path or ".." in parts.path or not SAFE_MEDIA.fullmatch(path):
        return None
    return path


def thumbnail_path(path):
    """The address to fetch a clip thumbnail from. Blink's old clip list gave thumbnail paths without the .jpg it needs;
    the current list (v4) gives complete addresses such as /api/v4/accounts/1/media/2/thumbnail/contents, used as they
    are (adding .jpg to them is what left Recordings with broken pictures on 3 December 2026)."""
    if path.endswith(".jpg") or "?" in path or path.startswith("/api/v4/") or path.endswith("/contents"):
        return path
    return path + ".jpg"


def to_entry(item):
    """One v4 media entry in the old shape, or None when it has no usable clip."""
    if not isinstance(item, dict) or item.get("deleted"):
        return None
    media = media_path(item.get("media"))
    name = item.get("device_name") or item.get("camera_name")
    if not media or not isinstance(name, str) or not isinstance(item.get("created_at"), str) or item.get("id") is None:
        return None
    return {**item, "device_name": name, "media": media, "thumbnail": media_path(item.get("thumbnail"))}


async def v4_clips(blink, since_epoch, pages, post):
    """Clips from the v4 list since `since_epoch`, following pagination keys for up to `pages` pages that hold clips.
    None when the first page gives no usable answer (v4 is not available here); otherwise what was collected."""
    clips = []
    key = None
    pages_with_clips = 0
    for _ in range(pages + MAX_EMPTY_PAGES):
        query = {"start_time": blink_time(since_epoch)}
        if key:
            query["pagination_key"] = key
        url = f"{blink.urls.base_url}/api/v4/accounts/{blink.account_id}/media?{urlencode(query)}"
        try:
            response = await post(blink, url)
        except Exception as exc:  # network or auth failure: same as no answer
            log.warning("Blink v4 clip list request failed (%s)", type(exc).__name__)
            response = None
        if not isinstance(response, dict) or not isinstance(response.get("media"), list):
            return None if key is None else clips
        page = [entry for entry in (to_entry(item) for item in response["media"]) if entry]
        clips.extend(page)
        pages_with_clips += bool(page)
        next_key = response.get("pagination_key")
        if not next_key or next_key == key or pages_with_clips >= pages:
            break
        key = str(next_key)
    return clips


async def cloud_clips(blink, since_epoch, pages=2, post=None):
    """The farm's Blink cloud clips since `since_epoch`, newest first. Asks the v4 list; falls back to blinkpy's old
    list (which stopped receiving new clips on 23 November 2026) only when v4 gives no usable answer."""
    if post is None:
        from blinkpy import api as blink_api
        post = blink_api.http_post
    clips = await v4_clips(blink, since_epoch, max(1, pages), post)
    if clips is None:
        log.warning("Blink's v4 clip list gave no usable answer; using the old list, which may miss recent clips")
        since = datetime.fromtimestamp(since_epoch, timezone.utc).strftime("%Y/%m/%d %H:%M:%S UTC")
        clips = await blink.get_videos_metadata(since=since, stop=max(2, min(pages + 1, 11)))
    seen = set()
    unique = []
    for clip in clips:
        ident = str(clip.get("id"))
        if ident in seen:
            continue
        seen.add(ident)
        unique.append(clip)
    return sorted(unique, key=lambda clip: str(clip.get("created_at", "")), reverse=True)
