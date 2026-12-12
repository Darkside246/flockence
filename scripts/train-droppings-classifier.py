"""Train the droppings check: a photo of droppings -> "looks normal" or "looks abnormal, show your vet".

Data: the AI4D poultry droppings set (Zenodo, CC BY 4.0; Machuve et al., Tanzania), unpacked so that each class is a
folder of JPEGs: healthy/, cocci/ (coccidiosis), ncd/ (Newcastle disease), salmo/ (salmonella). The four classes are
learned so mistakes can be studied, but Flockence only ever says normal or abnormal: a picture of droppings is not a
diagnosis, and the advice is always to show a vet.

Model: MobileNetV3-Large from torchvision (BSD), starting from its ImageNet weights, small enough to run on a CPU.

Run on the training machine (never on the web server, never with farm pictures until the owner says so):
  python -I scripts/train-droppings-classifier.py --data /data/ai4d/unpacked --out /root/runs/droppings
Writes model.pt (weights + class order + picture size) and report.json (per-class results on held-back pictures,
including how many abnormal pictures were called normal, the mistake that matters most).
"""
import argparse
import json
import random
import time
from pathlib import Path

CLASSES = ["healthy", "cocci", "ncd", "salmo"]
NORMAL = "healthy"
SIZE = 224


def split(files, seed=7, valid=0.1, test=0.1):
    """Per-class split into train/valid/test, the same every run. Files are sorted first so the seed decides alone."""
    rng = random.Random(seed)
    out = {"train": [], "valid": [], "test": []}
    for label, items in sorted(files.items()):
        items = sorted(items)
        rng.shuffle(items)
        n_test, n_valid = round(len(items) * test), round(len(items) * valid)
        out["test"] += [(p, label) for p in items[:n_test]]
        out["valid"] += [(p, label) for p in items[n_test:n_test + n_valid]]
        out["train"] += [(p, label) for p in items[n_test + n_valid:]]
    return out


def summary(pairs):
    """Per-class accuracy, confusion counts and the normal/abnormal view from (true, predicted) label pairs."""
    confusion = {t: {p: 0 for p in CLASSES} for t in CLASSES}
    for t, p in pairs:
        confusion[t][p] += 1
    per_class = {c: round(confusion[c][c] / max(1, sum(confusion[c].values())), 3) for c in CLASSES}
    abnormal = [(t, p) for t, p in pairs if t != NORMAL]
    normal = [(t, p) for t, p in pairs if t == NORMAL]
    return {
        "pictures": len(pairs), "accuracy": round(sum(t == p for t, p in pairs) / max(1, len(pairs)), 3),
        "perClass": per_class, "confusion": confusion,
        "abnormalCalledNormal": sum(p == NORMAL for _, p in abnormal), "abnormal": len(abnormal),
        "normalCalledAbnormal": sum(p != NORMAL for _, p in normal), "normal": len(normal),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--epochs", type=int, default=10)
    ap.add_argument("--batch", type=int, default=48)
    args = ap.parse_args()

    import torch
    from PIL import Image
    from torch import nn
    from torch.utils.data import DataLoader, Dataset
    from torchvision import models, transforms

    root = Path(args.data)
    files = {c: [p for p in (root / c).rglob("*") if p.suffix.lower() in (".jpg", ".jpeg", ".png")] for c in CLASSES}
    missing = [c for c in CLASSES if not files[c]]
    if missing:
        raise SystemExit(f"No pictures for: {', '.join(missing)} (expected folders under {root})")
    parts = split(files)
    print({k: len(v) for k, v in parts.items()}, {c: len(v) for c, v in files.items()}, flush=True)

    norm = transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
    train_tf = transforms.Compose([transforms.RandomResizedCrop(SIZE, scale=(0.6, 1)), transforms.RandomHorizontalFlip(),
                                   transforms.RandomVerticalFlip(), transforms.ColorJitter(0.3, 0.3, 0.2, 0.03),
                                   transforms.ToTensor(), norm])
    eval_tf = transforms.Compose([transforms.Resize(256), transforms.CenterCrop(SIZE), transforms.ToTensor(), norm])

    class Pictures(Dataset):
        def __init__(self, items, tf):
            self.items, self.tf = items, tf

        def __len__(self):
            return len(self.items)

        def __getitem__(self, i):
            path, label = self.items[i]
            with Image.open(path) as im:
                im.draft("RGB", (512, 512))  # large phone JPEGs: decode smaller, much faster
                return self.tf(im.convert("RGB")), CLASSES.index(label)

    device = "cuda" if torch.cuda.is_available() else "cpu"
    loaders = {k: DataLoader(Pictures(v, train_tf if k == "train" else eval_tf), batch_size=args.batch,
                             shuffle=k == "train", num_workers=6) for k, v in parts.items()}
    net = models.mobilenet_v3_large(weights=models.MobileNet_V3_Large_Weights.IMAGENET1K_V2)
    net.classifier[3] = nn.Linear(net.classifier[3].in_features, len(CLASSES))
    net.to(device)
    # Classes are unequal in size; weight the loss so the smaller ones count as much.
    counts = torch.tensor([sum(1 for _, l in parts["train"] if l == c) for c in CLASSES], dtype=torch.float)
    loss_fn = nn.CrossEntropyLoss(weight=(counts.sum() / counts / len(CLASSES)).to(device))
    opt = torch.optim.AdamW(net.parameters(), lr=3e-4, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, args.epochs)

    def predict(loader):
        net.eval()
        pairs = []
        with torch.no_grad():
            for x, y in loader:
                p = net(x.to(device)).argmax(1).cpu()
                pairs += [(CLASSES[a], CLASSES[b]) for a, b in zip(y.tolist(), p.tolist())]
        return pairs

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    best, started = -1.0, time.time()
    for epoch in range(args.epochs):
        net.train()
        for x, y in loaders["train"]:
            opt.zero_grad()
            loss_fn(net(x.to(device)), y.to(device)).backward()
            opt.step()
        sched.step()
        v = summary(predict(loaders["valid"]))
        print(f"epoch {epoch + 1}: valid accuracy {v['accuracy']}, abnormal called normal {v['abnormalCalledNormal']}/{v['abnormal']}", flush=True)
        if v["accuracy"] > best:
            best = v["accuracy"]
            torch.save({"state": net.state_dict(), "classes": CLASSES, "normal": NORMAL, "size": SIZE, "arch": "mobilenet_v3_large"}, out / "model.pt")

    net.load_state_dict(torch.load(out / "model.pt", map_location=device)["state"])
    report = {"data": "AI4D poultry droppings (Zenodo, CC BY 4.0)", "arch": "mobilenet_v3_large", "epochs": args.epochs,
              "minutes": round((time.time() - started) / 60, 1), "valid": summary(predict(loaders["valid"])),
              "test": summary(predict(loaders["test"]))}
    (out / "report.json").write_text(json.dumps(report, indent=1))
    print(json.dumps(report["test"], indent=1))
    print("DROPPINGS-DONE", flush=True)


if __name__ == "__main__":
    main()
