#!/usr/bin/env python3
"""Train the Flockence bird counter (services/detector) with RF-DETR. Run on a machine with an NVIDIA graphics card.

  pip install -r services/detector/requirements.txt
  python3 scripts/train-bird-detector.py --out runs/birds \\
      --dataset PIO=yolo:/data/pio/data \\
      --dataset FARM=coco:/data/farm/labels.json:/data/farm/images \\
      --dataset CHICKS4FREEID=parquet:/data/chicks4freeid/full-dataset \\
      --epochs 60

Each --dataset is NAME=yolo:<folder with images/<split> and labels/<split>>, NAME=coco:<annotations.json>:<images>
(the older NAME=<annotations.json>:<images> still means COCO), or for Chicks4FreeID NAME=parquet:<folder of its
full-dataset parquet files>, downloaded on the training machine with
  huggingface-cli download dariakern/Chicks4FreeID --repo-type dataset --include "full-dataset/*" --local-dir /data/chicks4freeid
(about 22 GB; do not git clone the whole repository, which holds every configuration and is far larger). A YOLO dataset keeps its own train / val / test split;
anything without one gets a seeded 15% held out. Licences decide what may be used:
  PIO           CC BY 4.0: allowed, with credit
  FARM          the owner's own labelled pictures: allowed
  CHICKS4FREEID CC BY 4.0: allowed, with credit (top-down backyard coops; hens and roosters count as birds,
                ducks are left out)
  CHICKENVERSE  CC BY-NC-SA 4.0: only with --chickenverse-commercial-licence (pass it once the authors' written
                permission is in hand)
  RFPOULTRY     Public Domain: allowed (Roboflow loum/poultry-chicken-ssauy v1; 640x640 pictures; broilers, chicks
                and poussins all count as birds). Use its train/_annotations.coco.json with the train folder.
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

ALLOWED = {
    "PIO": "CC BY 4.0 (PIO, Scientific Data 13, 801 (2026), doi:10.5281/zenodo.16686320)",
    "FARM": "The farm's own labelled pictures",
    "CHICKS4FREEID": "CC BY 4.0 (Chicks4FreeID, D. Kern et al., Animals 15(1):1 (2025), doi:10.57967/hf/2345)",
    "RFPOULTRY": "Public Domain (Roboflow Universe loum/poultry-chicken-ssauy, version 1, licence read from its README.dataset.txt on 8 Dec 2026)",
    "RFRAKESH": "CC BY 4.0 (Roboflow Universe rakesh-m-wngv4/poultry-6dvtg, version 3; chicken boxes only)",
    "RFCHICKS": "CC BY 4.0 (Roboflow Universe charan-7q0md/chickens-a4wpd, version 63; chicks of 1 to 4 weeks)",
    "RFSTRESS": "CC BY 4.0 (Roboflow Universe avitwins02/stress-detection-9jua6, version 2; normal and stressed chickens, both birds)",
    # Not birds: for the separate panting and egg models (--label open-beak / egg).
    "RFPANTING": "CC BY 4.0 (Roboflow Universe kltn-hi8uu/heat-stress-wuyw9, version 1; open beaks only)",
    "RFEGGS": "CC BY 4.0 (Roboflow Universe detel/eggs-0yyby, version 18; whole and broken eggs)",
    "RFEGGS2": "Public Domain (Roboflow Universe 2024-2ndsem-castisimo-khobee-3b/eggs-zf0pb, version 2)",
    # The same eggs set, broken eggs only: whole eggs become "nothing here", so the model learns cracked from whole.
    "RFCRACKED": "CC BY 4.0 (Roboflow Universe detel/eggs-0yyby, version 18; broken eggs only)",
}
# The categories that are birds, for COCO sets that also box other things. A name missing here keeps every box.
BIRD_CLASSES = {
    "RFRAKESH": {"chicken", "coloured"},  # leaves out HUMAN, fan, egg and Machine
    "RFCHICKS": {"1WOC", "2WOC", "3WOC", "4WOC"},
    "RFSTRESS": {"Chicken", "Stressed chicken"},
    "RFPOULTRY": {"Boiler-Chicken", "chicks", "poussin", "Chicken"},
    "RFPANTING": {"open-mouth"},  # a panting bird; the share panting is open beaks / birds counted
    "RFEGGS": {"Eggs", "-Break"},
    "RFEGGS2": {"egg"},
    "RFCRACKED": {"-Break"},
}
# What each non-bird dataset boxes; a run takes only datasets whose label matches --label.
DATASET_LABEL = {"RFPANTING": "open-beak", "RFEGGS": "egg", "RFEGGS2": "egg", "RFCRACKED": "cracked-egg"}
# Chicks4FreeID animal categories: 0 chicken, 1 duck, 2 rooster. Ducks are not counted as birds in a poultry pen.
CHICKS_BIRD_CATEGORIES = {0, 2}
NEEDS_LICENCE = {"CHICKENVERSE": "CC BY-NC-SA 4.0; used commercially with the authors' permission and attribution (owner, 8 Dec 2026): \"ChickenVerse: Dataset for Chicken Detection, Segmentation, and Behavior Recognition\", A. Amirivojdan, A. Nasiri, C. Badgujar, S. Hawkins, Y. Zhao and H. Gan (2026), doi:10.5281/zenodo.20672799"}
SIZES = {"nano": "RFDETRNano", "small": "RFDETRSmall", "medium": "RFDETRMedium", "large": "RFDETRLarge"}
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png"}
GROUPS = 13  # RF-DETR trains with 13 query groups (kept as a multiple, as before)


def widened_start(size, queries, out):
    """
    RF-DETR's published weights find up to 300 objects per picture (300 queries in each of 13 training groups), but a
    pen picture can hold far more birds: the PIO dataset's busiest has 1,151. Loading them into a model with more
    queries fails on the two query tables, so this writes a starting point for this run: every published weight kept,
    and each group's query tables widened by repeating the published queries, the copies nudged by a little noise so
    they do not start identical. Returns the file, or None when the published size already fits.
    """
    import os
    import torch
    import rfdetr
    from rfdetr import config as rf_config
    conf = getattr(rf_config, SIZES[size] + "Config")()
    if queries <= conf.num_queries:
        return None
    getattr(rfdetr, SIZES[size])()  # downloads the published weights (checked by RF-DETR) if not already here
    published = Path(os.path.expanduser("~/.roboflow/models")) / str(conf.pretrain_weights)
    if not published.is_file():
        published = Path(str(conf.pretrain_weights))
    checkpoint = torch.load(published, map_location="cpu", weights_only=False)  # RF-DETR's own published file
    state, groups = checkpoint["model"], conf.group_detr
    generator = torch.Generator().manual_seed(42)
    for key in ("refpoint_embed.weight", "query_feat.weight"):
        table = state[key]
        base = table.shape[0] // groups
        table = table.reshape(groups, base, -1)
        wide = table[:, torch.arange(queries) % base, :].clone()
        noise = torch.randn(wide[:, base:, :].shape, generator=generator) * float(table.std()) * 0.02
        wide[:, base:, :] += noise
        state[key] = wide.reshape(groups * queries, -1)
    if "args" in checkpoint:
        for name in ("num_queries", "num_select"):
            setattr(checkpoint["args"], name, queries)
    start = out / "start-weights.pth"
    torch.save({"model": state, "args": checkpoint.get("args")}, start)
    return start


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


def yolo_line_from_box(box, width, height):
    """A YOLO line for one pixel box (left, top, right, bottom), or None when it is empty or outside the picture."""
    if not box or width <= 0 or height <= 0:
        return None
    left, top, right, bottom = (max(0, min(v, lim)) for v, lim in zip(box, (width, height, width, height)))
    if right <= left or bottom <= top:
        return None
    return f"0 {(left + right) / 2 / width:.6f} {(top + bottom) / 2 / height:.6f} {(right - left) / width:.6f} {(bottom - top) / height:.6f}"


def is_held_out(key, share=0.15):
    """A fixed held-out choice per picture, the same on every run."""
    import zlib
    return zlib.crc32(key.encode()) % 1000 < int(share * 1000)


def image_suffix(data):
    return ".png" if data[:8] == b"\x89PNG\r\n\x1a\n" else ".jpg"


def chicks_bird_boxes(instances, box_of):
    """The bird boxes of one Chicks4FreeID picture: hens and roosters, not ducks. box_of(mask_bytes) gives the
    pixel box around a mask (the training script uses PIL's getbbox)."""
    boxes = []
    for animal in instances or []:
        if animal.get("animal_category") not in CHICKS_BIRD_CATEGORIES:
            continue
        mask = (animal.get("instance_mask") or {}).get("bytes")
        box = box_of(mask) if mask else None
        if box:
            boxes.append(box)
    return boxes


def add_chicks4freeid(folder, prefix, work):
    """Chicks4FreeID's full-dataset parquet files: each picture with one mask per animal. Hens and roosters become
    bird boxes (the box around each mask); ducks are left out. About 15% of pictures are held out, the same each run."""
    import io
    import pyarrow.parquet as pq
    from PIL import Image

    def box_of(mask_bytes):
        with Image.open(io.BytesIO(mask_bytes)) as mask:
            return mask.convert("L").getbbox()

    files = sorted(Path(folder).glob("*.parquet"))
    if not files:
        raise SystemExit(f"{folder}: no parquet files. Download the full-dataset configuration of dariakern/Chicks4FreeID.")
    counts = {"train": 0, "valid": 0}
    for file in files:
        for row_number, batch in enumerate(pq.ParquetFile(file).iter_batches(batch_size=4, columns=["image", "instances"])):
            for n, row in enumerate(batch.to_pylist()):
                data = (row.get("image") or {}).get("bytes")
                if not data:
                    continue
                with Image.open(io.BytesIO(data)) as picture:
                    width, height = picture.size
                lines = [line for line in (yolo_line_from_box(b, width, height) for b in chicks_bird_boxes(row.get("instances"), box_of)) if line]
                name = f"{prefix}_{file.stem}_{row_number:04d}_{n}"
                split = "valid" if is_held_out(name) else "train"
                (work / split / "images").mkdir(parents=True, exist_ok=True)
                (work / split / "labels").mkdir(parents=True, exist_ok=True)
                (work / split / "images" / (name + image_suffix(data))).write_bytes(data)
                (work / split / "labels" / (name + ".txt")).write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
                counts[split] += 1
    return counts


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


def add_coco(annotations, images_dir, prefix, work, seed=42, keep=None):
    """Convert a COCO dataset to YOLO labels (one class, bird), with a seeded held-out set. keep, when given, is the
    set of category names that are birds; boxes of other categories (people, fans, eggs) are left out."""
    data = json.loads(Path(annotations).read_text(encoding="utf-8"))
    names = {c["id"]: str(c.get("name", "")).strip().lower() for c in data.get("categories", [])}
    wanted = {n.lower() for n in keep} if keep else None
    by_image = {}
    for a in data.get("annotations", []):
        if wanted is not None and names.get(a.get("category_id")) not in wanted:
            continue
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
        raise SystemExit(f"Unknown dataset {name}. Use PIO, FARM, CHICKS4FREEID, RFPOULTRY, RFRAKESH, RFCHICKS, RFSTRESS, CHICKENVERSE, RFPANTING, RFEGGS, RFEGGS2 or RFCRACKED.")
    if rest.startswith("parquet:"):
        folder = rest[len("parquet:"):]
        if not folder:
            raise SystemExit("A parquet dataset is NAME=parquet:<folder>")
        return name, "parquet", (Path(folder),)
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
    p.add_argument("--label", default="bird", help="what the model finds: bird (default), or open-beak / egg for the panting and egg models")
    p.add_argument("--chickenverse-commercial-licence", action="store_true")
    p.add_argument("--start-from", type=Path, default=None,
                   help="a checkpoint from an earlier run of this script (checkpoint_best_total.pth) to keep training from; use the same --max-birds")
    args = p.parse_args()
    work = args.out / "data"
    if work.exists():
        raise SystemExit(f"{work} already exists; choose a new --out.")
    credits = []
    for text in args.dataset:
        name, kind, paths = parse_dataset(text, args.chickenverse_commercial_licence)
        if DATASET_LABEL.get(name, "bird") != args.label:
            raise SystemExit(f"{name} boxes {DATASET_LABEL.get(name, 'bird')}, not {args.label}: it cannot go in this run.")
        counts = (add_yolo(paths[0], name, work) if kind == "yolo"
                  else add_chicks4freeid(paths[0], name, work) if kind == "parquet"
                  else add_coco(paths[0], paths[1], name, work, keep=BIRD_CLASSES.get(name)))
        credits.append({"dataset": name, "licence": ALLOWED.get(name) or NEEDS_LICENCE[name], **counts})
        print(f"{name}: " + ", ".join(f"{v} {k}" for k, v in counts.items()))
    (work / "data.yaml").write_text(f"names:\n  - {args.label}\nnc: 1\ntrain: train/images\nval: valid/images\n" + ("test: test/images\n" if (work / "test").exists() else ""), encoding="utf-8")

    import rfdetr  # on the training machine only
    queries = queries_for(args.max_birds)
    options = {"num_queries": queries, "num_select": queries, **({"resolution": args.resolution} if args.resolution else {})}
    if args.start_from and not args.start_from.is_file():
        raise SystemExit(f"{args.start_from} is not a file.")
    start = args.start_from or widened_start(args.size, queries, args.out)
    if start:
        # Our own file: an earlier run's result, or made just above from RF-DETR's published weights.
        options.update(pretrain_weights=str(start), trust_checkpoint=True)
    model = getattr(rfdetr, SIZES[args.size])(**options)
    model.train(dataset_dir=str(work), epochs=args.epochs, batch_size="auto", lr=args.lr, output_dir=str(args.out / "train"))

    best = args.out / "train" / "checkpoint_best_total.pth"
    trained = rfdetr.RFDETR.from_checkpoint(str(best), trust_checkpoint=True)  # this run's own result
    from PIL import Image
    measured, by_dataset = {}, {}
    for split in ("valid", "test"):
        pairs, named = [], {}
        for image in sorted((work / split / "images").glob("*")) if (work / split).exists() else []:
            real = len(yolo_bird_lines((work / split / "labels" / (image.stem + ".txt")).read_text(encoding="utf-8")))
            found = trained.predict(Image.open(image).convert("RGB"), threshold=args.score, include_source_image=False)
            pairs.append((len(found.xyxy), real))
            named.setdefault(image.stem.split("_", 1)[0], []).append((len(found.xyxy), real))
        measured[split] = count_errors(pairs)
        # Each dataset's own pictures scored apart, so runs with different datasets can be compared on the same ones.
        by_dataset[split] = {name: count_errors(rows) for name, rows in sorted(named.items())} if named else None
    report = {"model": f"RF-DETR {args.size} (Apache 2.0)", "maxBirds": queries, "datasets": credits, "birdCount": measured,
              "birdCountByDataset": by_dataset, "startedFrom": str(start) if start else "RF-DETR published weights",
              "label": args.label, "scoreThreshold": args.score, "weights": str(best)}
    (args.out / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"\nSet DETECTOR_WEIGHTS={best} on the detector machine.")


if __name__ == "__main__":
    sys.exit(main())
