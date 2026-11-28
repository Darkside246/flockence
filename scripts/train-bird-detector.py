#!/usr/bin/env python3
"""Train the Flockence bird counter (services/detector) with RF-DETR. Run on a machine with an NVIDIA graphics card.

  pip install -r services/detector/requirements.txt
  python3 scripts/train-bird-detector.py --out runs/birds \\
      --dataset PIO=yolo:/data/pio/data \\
      --dataset FARM=coco:/data/farm/labels.json:/data/farm/images \\
      --epochs 60

Each --dataset is NAME=yolo:<folder with images/<split> and labels/<split>> or NAME=coco:<annotations.json>:<images>
(the older NAME=<annotations.json>:<images> still means COCO). A YOLO dataset keeps its own train / val / test split;
anything without one gets a seeded 15% held out. Licences decide what may be used:
  PIO           CC BY 4.0: allowed, with credit
  FARM          the owner's own labelled pictures: allowed
  CHICKENVERSE  CC BY-NC-SA 4.0: only with --chickenverse-commercial-licence (pass it once the authors' written
                permission is in hand)
Other names are refused.

RF-DETR (Roboflow) is Apache 2.0 for the Nano, Small, Medium and Large sizes used here. It starts from its COCO
weights and learns one class, "bird". Crowded broiler pens can hold hundreds of birds in one picture, so the model is
built to find up to --max-birds at once (RF-DETR's usual 300 would undercount). After training, the best checkpoint
counts the birds in every held-out picture, and report.json gives the count error next to the dataset credits. Set
DETECTOR_WEIGHTS to the printed checkpoint on the detector machine.
"""
import argparse
import json
import random
import shutil
import sys
from pathlib import Path

ALLOWED = {"PIO": "CC BY 4.0 (PIO, Scientific Data 13, 801 (2026), doi:10.5281/zenodo.16686320)", "FARM": "The farm's own labelled pictures"}
NEEDS_LICENCE = {"CHICKENVERSE": "CC BY-NC-SA 4.0; used under the authors' written commercial permission"}
SIZES = {"nano": "RFDETRNano", "small": "RFDETRSmall", "medium": "RFDETRMedium", "large": "RFDETRLarge"}
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png"}
GROUPS = 13  # RF-DETR trains with 13 query groups; the query count must divide by it


def queries_for(max_birds):
    """The query count for up to max_birds birds: at least 300, rounded up to a multiple of RF-DETR's 13 groups."""
    n = max(300, int(max_birds))
    return n + (-n) % GROUPS


def yolo_bird_lines(text):
    """The well-formed boxes in a YOLO label file, as class 0 ("bird")."""
    out = []
    for line in str(text or "").splitlines():
        parts = line.split()
        if len(parts) < 5 or not parts[0].isdigit():
            continue
        try:
            cx, cy, w, h = (float(v) for v in parts[1:5])
        except ValueError:
            continue
        if all(0 <= v <= 1.0001 for v in (cx, cy, w, h)) and w > 0 and h > 0:
            out.append(f"0 {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}")
    return out


SPLIT_NAMES = {"train": "train", "val": "valid", "valid": "valid", "validation": "valid", "test": "test"}


def held_out(items, seed=42, share=0.15):
    """A seeded split of a list into (train, valid)."""
    items = sorted(items, key=str)
    random.Random(seed).shuffle(items)
    cut = max(1, int(len(items) * share)) if len(items) > 1 else 0
    return items[cut:], items[:cut]


def write_example(work, split, name, image, lines):
    (work / split / "images").mkdir(parents=True, exist_ok=True)
    (work / split / "labels").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(image, work / split / "images" / (name + image.suffix.lower()))
    (work / split / "labels" / (name + ".txt")).write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")


def add_yolo(folder, prefix, work, seed=42):
    """Copy a YOLO dataset (images/<split>/x.jpg with labels/<split>/x.txt) in, keeping its splits."""
    folder = Path(folder)
    found = {}
    for image in sorted((folder / "images").glob("*/*")):
        if image.suffix.lower() not in IMAGE_SUFFIXES or image.is_symlink():
            continue
        label = folder / "labels" / image.parent.name / (image.stem + ".txt")
        if label.is_file():
            found.setdefault(image.parent.name.lower(), []).append((image, label))
    if not found:
        raise SystemExit(f"{folder}: no images/<split>/*.jpg with matching labels/<split>/*.txt")
    plan = {}
    for split, pairs in found.items():
        plan.setdefault(SPLIT_NAMES.get(split, "train"), []).extend(pairs)
    if not plan.get("valid"):
        plan["train"], plan["valid"] = held_out(plan.get("train", []), seed)
    counts = {}
    for split, pairs in plan.items():
        for image, label in pairs:
            write_example(work, split, f"{prefix}_{image.stem}", image, yolo_bird_lines(label.read_text(encoding="utf-8", errors="replace")))
        counts[split] = len(pairs)
    return counts


def add_coco(annotations, images_dir, prefix, work, seed=42):
    """Convert a COCO dataset to YOLO labels (one class, bird), with a seeded held-out set."""
    data = json.loads(Path(annotations).read_text(encoding="utf-8"))
    by_image = {}
    for a in data.get("annotations", []):
        by_image.setdefault(a["image_id"], []).append(a["bbox"])
    train, valid = held_out(data.get("images", []), seed) if data.get("images") else ([], [])
    counts = {"train": 0, "valid": 0}
    for split, images in (("train", sorted(train, key=lambda i: str(i["file_name"]))), ("valid", sorted(valid, key=lambda i: str(i["file_name"])))):
        for image in images:
            src = Path(images_dir) / Path(image["file_name"]).name
            if not src.is_file() or src.is_symlink():
                continue
            w, h = image["width"], image["height"]
            lines = [f"0 {(x + bw / 2) / w:.6f} {(y + bh / 2) / h:.6f} {bw / w:.6f} {bh / h:.6f}" for x, y, bw, bh in by_image.get(image["id"], []) if bw > 0 and bh > 0]
            write_example(work, split, f"{prefix}_{src.stem}", src, lines)
            counts[split] += 1
    return counts


def parse_dataset(text, chickenverse_ok):
    """NAME=yolo:folder, NAME=coco:annotations.json:images, or the older NAME=annotations.json:images."""
    name, _, rest = text.partition("=")
    name = name.strip().upper()
    if name in NEEDS_LICENCE and not chickenverse_ok:
        raise SystemExit(f"{name} is {NEEDS_LICENCE[name].split(';')[0]}: pass --chickenverse-commercial-licence once the written permission is in hand.")
    if name not in ALLOWED and name not in NEEDS_LICENCE:
        raise SystemExit(f"Unknown dataset {name}. Use PIO, FARM or CHICKENVERSE.")
    if rest.startswith("yolo:"):
        folder = rest[len("yolo:"):]
        if not folder:
            raise SystemExit("A YOLO dataset is NAME=yolo:<folder>")
        return name, "yolo", (Path(folder),)
    if rest.startswith("coco:"):
        rest = rest[len("coco:"):]
    annotations, _, images = rest.partition(":")
    if not annotations or not images:
        raise SystemExit("Each --dataset is NAME=yolo:<folder> or NAME=coco:<annotations.json>:<images folder>")
    return name, "coco", (Path(annotations), Path(images))


def count_errors(pairs):
    """Count error over (predicted, real) pairs: mean miss in birds, mean % miss, share within 10%."""
    if not pairs:
        return None
    miss = [abs(p - r) for p, r in pairs]
    pct = [abs(p - r) / r for p, r in pairs if r > 0]
    return {
        "pictures": len(pairs),
        "meanMiss": round(sum(miss) / len(miss), 1),
        "meanMissPercent": round(100 * sum(pct) / len(pct), 1) if pct else None,
        "within10Percent": round(100 * sum(1 for v in pct if v <= 0.1) / len(pct)) if pct else None,
        "bias": round(sum(p - r for p, r in pairs) / len(pairs), 1),
    }


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dataset", action="append", required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--epochs", type=int, default=60)
    p.add_argument("--size", choices=sorted(SIZES), default="medium", help="RF-DETR size (Apache 2.0 sizes only)")
    p.add_argument("--resolution", type=int, default=None, help="input size in pixels; larger helps small birds (RF-DETR checks it)")
    p.add_argument("--max-birds", type=int, default=1000, help="most birds the model may find in one picture")
    p.add_argument("--lr", type=float, default=1e-4)
    p.add_argument("--score", type=float, default=0.25, help="score above which a box counts as a bird when measuring")
    p.add_argument("--chickenverse-commercial-licence", action="store_true")
    args = p.parse_args()
    work = args.out / "data"
    if work.exists():
        raise SystemExit(f"{work} already exists; choose a new --out.")
    credits = []
    for text in args.dataset:
        name, kind, paths = parse_dataset(text, args.chickenverse_commercial_licence)
        counts = add_yolo(paths[0], name, work) if kind == "yolo" else add_coco(paths[0], paths[1], name, work)
        credits.append({"dataset": name, "licence": ALLOWED.get(name) or NEEDS_LICENCE[name], **counts})
        print(f"{name}: " + ", ".join(f"{v} {k}" for k, v in counts.items()))
    (work / "data.yaml").write_text("names:\n  - bird\nnc: 1\ntrain: train/images\nval: valid/images\n" + ("test: test/images\n" if (work / "test").exists() else ""), encoding="utf-8")

    import rfdetr  # on the training machine only
    queries = queries_for(args.max_birds)
    options = {"num_queries": queries, "num_select": queries, **({"resolution": args.resolution} if args.resolution else {})}
    model = getattr(rfdetr, SIZES[args.size])(**options)
    model.train(dataset_dir=str(work), epochs=args.epochs, batch_size="auto", lr=args.lr, output_dir=str(args.out / "train"))

    best = args.out / "train" / "checkpoint_best_total.pth"
    trained = rfdetr.RFDETR.from_checkpoint(str(best))
    from PIL import Image
    measured = {}
    for split in ("valid", "test"):
        pairs = []
        for image in sorted((work / split / "images").glob("*")) if (work / split).exists() else []:
            real = len(yolo_bird_lines((work / split / "labels" / (image.stem + ".txt")).read_text(encoding="utf-8")))
            found = trained.predict(Image.open(image).convert("RGB"), threshold=args.score, include_source_image=False)
            pairs.append((len(found.xyxy), real))
        measured[split] = count_errors(pairs)
    report = {"model": f"RF-DETR {args.size} (Apache 2.0)", "maxBirds": queries, "datasets": credits, "birdCount": measured,
              "scoreThreshold": args.score, "weights": str(best)}
    (args.out / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"\nSet DETECTOR_WEIGHTS={best} on the detector machine.")


if __name__ == "__main__":
    sys.exit(main())
