"""Flockence bird counter: a small detector service (Vision Intelligence phase 2, 2026-11-27).

Runs on its own machine, ideally with a graphics card, so counting scales apart from the web app. The app sends up to
three JPEG pictures; the service returns one box per bird it finds in each, as fractions of the picture:
[x1, y1, x2, y2, score]. Flockence turns those into counts and still-bird checks (lib/detector-rules.mjs).

Env:
  DETECTOR_TOKEN    shared secret, 32+ characters (the app sends it as a Bearer token)
  DETECTOR_WEIGHTS  the trained RF-DETR checkpoint (checkpoint_best_total.pth from scripts/train-bird-detector.py);
                    without it the service says so
  DETECTOR_MIN_SCORE (optional, default 0.25: on the farm's own camera, two hand-checked pictures of 9 Dec 2026, it
                    found 120 of 132 visible birds at 0.25 against 104 at 0.40, with 3 false boxes against 1; the
                    misses are birds behind feeders, posts and the fan. On public held-out pictures 0.40 was better.
                    The app counts at whatever cut-off the service reports.)
  PANTING_WEIGHTS   (optional) the panting model (open beaks; scripts/train-bird-detector.py --label open-beak). When
                    set, a request with "panting": true also returns open-beak boxes per picture.
  PANTING_MIN_SCORE (optional, default 0.40; tune on the farm's own pictures)
  EGG_WEIGHTS       (optional) the egg model (--label egg). When set, a request with "eggs": true also returns egg
                    boxes per picture (cameras with "Watch for eggs" on).
  EGG_MIN_SCORE     (optional, default 0.40: 1.4% miss on held-out pictures, best of 0.25 to 0.70)
  CRACKED_WEIGHTS   (optional) the cracked-egg model (--label cracked-egg), run with the egg model
  CRACKED_MIN_SCORE (optional, default 0.50)
  DETECTOR_THREADS  (optional) CPU threads for the models; a graphics card is not needed at one check every 20 minutes

The model is RF-DETR (Roboflow, Apache 2.0: commercially usable). Sizes Nano to Large only; the larger "plus" sizes
carry a different licence and are not used.

Run:  uvicorn app:app --host 127.0.0.1 --port 8090   (behind HTTPS if it is on another machine)
The model is loaded only when weights are set, so nothing heavy is needed to run the tests.
"""
import hmac
import os
import time

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel

from detector_core import boxes_from, clearest, decode_images

TOKEN = os.environ.get("DETECTOR_TOKEN", "")
WEIGHTS = os.environ.get("DETECTOR_WEIGHTS", "")
MIN_SCORE = float(os.environ.get("DETECTOR_MIN_SCORE", "0.25"))
PANTING_WEIGHTS = os.environ.get("PANTING_WEIGHTS", "")
PANTING_MIN_SCORE = float(os.environ.get("PANTING_MIN_SCORE", "0.40"))
EGG_WEIGHTS = os.environ.get("EGG_WEIGHTS", "")
EGG_MIN_SCORE = float(os.environ.get("EGG_MIN_SCORE", "0.40"))
CRACKED_WEIGHTS = os.environ.get("CRACKED_WEIGHTS", "")
CRACKED_MIN_SCORE = float(os.environ.get("CRACKED_MIN_SCORE", "0.50"))


def require_token(authorization: str = Header(default="")):
    if len(TOKEN) < 32:
        raise HTTPException(503, "The detector token is not set.")
    given = authorization.removeprefix("Bearer ")
    if not hmac.compare_digest(given.encode(), TOKEN.encode()):
        raise HTTPException(401, "Not allowed.")


_models = {}


def load(path, what):
    """A trained model, loaded once on first use (RF-DETR; see scripts/train-bird-detector.py)."""
    if path not in _models:
        if not path or not os.path.isfile(path):
            raise HTTPException(503, f"No trained weights are set ({what}).")
        threads = os.environ.get("DETECTOR_THREADS", "")
        if threads.isdigit():
            import torch
            torch.set_num_threads(int(threads))
        from rfdetr import RFDETR  # only on the detector machine
        # The checkpoint records its own size, resolution and query count. It is the farm's own file from the
        # training script, set by the server owner in the environment, so it is trusted.
        _models[path] = RFDETR.from_checkpoint(path, trust_checkpoint=True)
    return _models[path]


def model():
    return load(WEIGHTS, "DETECTOR_WEIGHTS")


app = FastAPI(title="Flockence bird counter", dependencies=[Depends(require_token)], docs_url=None, redoc_url=None)


class DetectRequest(BaseModel):
    images: list[str]
    panting: bool = False
    eggs: bool = False


@app.get("/health")
def health():
    return {"ok": True, "weights": bool(WEIGHTS and os.path.isfile(WEIGHTS)), "panting": bool(PANTING_WEIGHTS and os.path.isfile(PANTING_WEIGHTS)), "eggs": bool(EGG_WEIGHTS and os.path.isfile(EGG_WEIGHTS)), "cracked": bool(CRACKED_WEIGHTS and os.path.isfile(CRACKED_WEIGHTS))}


@app.post("/detect")
def detect(body: DetectRequest):
    try:
        pictures = decode_images(body.images)
    except ValueError as error:
        raise HTTPException(400, str(error))
    import io
    from PIL import Image  # installed with rfdetr
    detector = model()
    # Panting only when asked (heat checks) and set up; without it the bird count goes on alone.
    panting = load(PANTING_WEIGHTS, "PANTING_WEIGHTS") if body.panting and PANTING_WEIGHTS and os.path.isfile(PANTING_WEIGHTS) else None
    eggs = load(EGG_WEIGHTS, "EGG_WEIGHTS") if body.eggs and EGG_WEIGHTS and os.path.isfile(EGG_WEIGHTS) else None
    cracked = load(CRACKED_WEIGHTS, "CRACKED_WEIGHTS") if eggs is not None and CRACKED_WEIGHTS and os.path.isfile(CRACKED_WEIGHTS) else None
    started = time.time()
    images = [Image.open(io.BytesIO(data)).convert("RGB") for data in pictures]
    frames = []
    for image in images:
        found = detector.predict(image, threshold=MIN_SCORE, include_source_image=False)
        frames.append({"boxes": boxes_from(found.xyxy.tolist(), found.confidence.tolist(), image.width, image.height, MIN_SCORE)})
    # The extra models run once, on the picture with the most birds: the app reads panting from that picture only,
    # and eggs do not move between pictures seconds apart. The other pictures get empty lists. Cracked eggs are looked
    # for only when eggs are in view. Measured on the VPS CPU (9 Dec 2026): all four models on every picture took 13 s.
    best = clearest([f["boxes"] for f in frames])
    if best >= 0 and (panting is not None or eggs is not None):
        image = images[best]
        def run(m, threshold):
            found = m.predict(image, threshold=threshold, include_source_image=False)
            return boxes_from(found.xyxy.tolist(), found.confidence.tolist(), image.width, image.height, threshold)
        extra = {}
        if panting is not None:
            extra["panting"] = run(panting, PANTING_MIN_SCORE)
        if eggs is not None:
            extra["eggs"] = run(eggs, EGG_MIN_SCORE)
            if cracked is not None:
                extra["cracked"] = run(cracked, CRACKED_MIN_SCORE) if extra["eggs"] else []
        for i, frame in enumerate(frames):
            for key, boxes in extra.items():
                frame[key] = boxes if i == best else []
    return {"model": os.path.basename(WEIGHTS)[:80], "minScore": MIN_SCORE, "frames": frames, "ms": round((time.time() - started) * 1000),
            **({"pantingModel": os.path.basename(PANTING_WEIGHTS)[:80]} if panting is not None else {}),
            **({"eggModel": os.path.basename(EGG_WEIGHTS)[:80]} if eggs is not None else {})}
