import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

SCRIPT = Path(__file__).resolve().parents[3] / "scripts" / "train-bird-detector.py"
spec = importlib.util.spec_from_file_location("train_bird_detector", SCRIPT)
train = importlib.util.module_from_spec(spec)
spec.loader.exec_module(train)
DROP = Path(__file__).resolve().parents[3] / "scripts" / "train-droppings-classifier.py"
dspec = importlib.util.spec_from_file_location("train_droppings", DROP)
droppings = importlib.util.module_from_spec(dspec)
dspec.loader.exec_module(droppings)


class TrainingTests(unittest.TestCase):
    def test_licences_decide_which_datasets_may_be_used(self):
        self.assertEqual(train.parse_dataset("pio=yolo:/data/pio", False)[:2], ("PIO", "yolo"))
        self.assertEqual(train.parse_dataset("FARM=coco:a.json:imgs", False)[:2], ("FARM", "coco"))
        self.assertEqual(train.parse_dataset("FARM=a.json:imgs", False)[2], (Path("a.json"), Path("imgs")), "the older form still means COCO")
        with self.assertRaises(SystemExit):
            train.parse_dataset("CHICKENVERSE=coco:a.json:imgs", False)
        self.assertEqual(train.parse_dataset("CHICKENVERSE=coco:a.json:imgs", True)[0], "CHICKENVERSE")
        with self.assertRaises(SystemExit):
            train.parse_dataset("RANDOM=yolo:/x", True)
        with self.assertRaises(SystemExit):
            train.parse_dataset("PIO=yolo:", False)

    def test_crowded_pens_get_enough_queries(self):
        self.assertEqual(train.queries_for(100), 312, "never fewer than RF-DETR's 300, rounded to its 13 groups")
        self.assertEqual(train.queries_for(1000), 1001)
        self.assertEqual(train.queries_for(1300) % 13, 0)

    def test_yolo_lines_are_cleaned_to_one_bird_class(self):
        self.assertEqual(train.yolo_bird_lines("0 0.5 0.5 0.1 0.1\n3 0.2 0.2 0.05 0.05\nbad\n0 1.5 0.5 0.1 0.1\n0 0.5 0.5 0 0.1"),
                         ["0 0.500000 0.500000 0.100000 0.100000", "0 0.200000 0.200000 0.050000 0.050000"])

    def test_a_yolo_dataset_keeps_its_splits(self):
        with TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            for split, names in (("train", ["a", "b"]), ("val", ["c"])):
                (tmp / "pio" / "images" / split).mkdir(parents=True)
                (tmp / "pio" / "labels" / split).mkdir(parents=True)
                for n in names:
                    (tmp / "pio" / "images" / split / f"{n}.jpg").write_bytes(b"\xff\xd8\xff")
                    (tmp / "pio" / "labels" / split / f"{n}.txt").write_text("0 0.5 0.5 0.1 0.1\n0 0.2 0.2 0.1 0.1\n")
            (tmp / "pio" / "images" / "train" / "unlabelled.jpg").write_bytes(b"\xff\xd8\xff")
            counts = train.add_yolo(tmp / "pio", "PIO", tmp / "work")
            self.assertEqual(counts, {"train": 2, "valid": 1})
            self.assertTrue((tmp / "work" / "valid" / "images" / "PIO_c.jpg").is_file())
            self.assertEqual(len((tmp / "work" / "train" / "labels" / "PIO_a.txt").read_text().splitlines()), 2)

    def test_a_single_split_gets_a_held_out_share(self):
        with TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            (tmp / "d" / "images" / "all").mkdir(parents=True)
            (tmp / "d" / "labels" / "all").mkdir(parents=True)
            for i in range(20):
                (tmp / "d" / "images" / "all" / f"p{i}.jpg").write_bytes(b"\xff\xd8\xff")
                (tmp / "d" / "labels" / "all" / f"p{i}.txt").write_text("0 0.5 0.5 0.1 0.1\n")
            self.assertEqual(train.add_yolo(tmp / "d", "FARM", tmp / "work"), {"train": 17, "valid": 3})

    def test_coco_boxes_become_yolo_labels_with_a_held_out_set(self):
        with TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            (tmp / "imgs").mkdir()
            images = []
            for i in range(10):
                (tmp / "imgs" / f"p{i}.jpg").write_bytes(b"\xff\xd8\xff")
                images.append({"id": i, "file_name": f"p{i}.jpg", "width": 200, "height": 100})
            coco = {"images": images, "annotations": [{"image_id": 0, "bbox": [50, 25, 20, 10]}, {"image_id": 0, "bbox": [0, 0, 0, 5]}]}
            (tmp / "a.json").write_text(json.dumps(coco))
            counts = train.add_coco(tmp / "a.json", tmp / "imgs", "FARM", tmp / "work")
            self.assertEqual(counts, {"train": 9, "valid": 1})
            labels = {p.name: p.read_text() for p in (tmp / "work").rglob("labels/*.txt")}
            self.assertEqual(labels["FARM_p0.txt"], "0 0.300000 0.300000 0.100000 0.100000\n", "centre and size as fractions; empty boxes dropped")

    def test_chicks4freeid_is_allowed_and_read_from_parquet(self):
        self.assertEqual(train.parse_dataset("chicks4freeid=parquet:/data/c4f/full-dataset", False),
                         ("CHICKS4FREEID", "parquet", (Path("/data/c4f/full-dataset"),)))
        with self.assertRaises(SystemExit):
            train.parse_dataset("CHICKS4FREEID=parquet:", False)
        self.assertIn("CC BY 4.0", train.ALLOWED["CHICKS4FREEID"])

    def test_chicks4freeid_hens_and_roosters_are_birds_ducks_are_not(self):
        boxes = {b"hen": (10, 20, 30, 60), b"duck": (0, 0, 5, 5), b"rooster": (50, 50, 90, 100)}
        instances = [
            {"animal_category": 0, "instance_mask": {"bytes": b"hen"}},
            {"animal_category": 1, "instance_mask": {"bytes": b"duck"}},
            {"animal_category": 2, "instance_mask": {"bytes": b"rooster"}},
            {"animal_category": 0, "instance_mask": None},
        ]
        self.assertEqual(train.chicks_bird_boxes(instances, boxes.get), [(10, 20, 30, 60), (50, 50, 90, 100)])
        self.assertEqual(train.chicks_bird_boxes(None, boxes.get), [])

    def test_mask_boxes_become_yolo_lines(self):
        self.assertEqual(train.yolo_line_from_box((10, 20, 30, 60), 100, 200), "0 0.200000 0.200000 0.200000 0.200000")
        self.assertEqual(train.yolo_line_from_box((90, 0, 150, 10), 100, 100), "0 0.950000 0.050000 0.100000 0.100000", "clipped to the picture")
        self.assertIsNone(train.yolo_line_from_box(None, 100, 100))
        self.assertIsNone(train.yolo_line_from_box((5, 5, 5, 9), 100, 100))

    def test_held_out_choice_is_fixed_and_about_15_percent(self):
        names = [f"CHICKS4FREEID_train-{i:05d}_0000_{j}" for i in range(50) for j in range(4)]
        first = [train.is_held_out(n) for n in names]
        self.assertEqual(first, [train.is_held_out(n) for n in names])
        self.assertTrue(0.08 < sum(first) / len(first) < 0.25)
        self.assertEqual(train.image_suffix(b"\x89PNG\r\n\x1a\n...."), ".png")
        self.assertEqual(train.image_suffix(b"\xff\xd8\xff...."), ".jpg")

    def test_count_errors(self):
        self.assertIsNone(train.count_errors([]))
        self.assertEqual(train.count_errors([(95, 100), (110, 100), (0, 0)]),
                         {"pictures": 3, "meanMiss": 5.0, "meanMissPercent": 7.5, "within10Percent": 100, "bias": 1.7})

    def test_cracked_eggs_are_their_own_model(self):
        self.assertEqual(train.parse_dataset("rfcracked=coco:/d/a.json:/d", False)[:2], ("RFCRACKED", "coco"))
        self.assertEqual(train.BIRD_CLASSES["RFCRACKED"], {"-Break"})
        self.assertEqual(train.DATASET_LABEL["RFCRACKED"], "cracked-egg")


class DroppingsTests(unittest.TestCase):
    def test_split_is_per_class_fixed_and_never_overlaps(self):
        files = {c: [f"{c}/{i}.jpg" for i in range(50)] for c in droppings.CLASSES}
        a, b = droppings.split(files), droppings.split(files)
        self.assertEqual(a, b)
        self.assertEqual([len(a[k]) for k in ("train", "valid", "test")], [160, 20, 20])
        seen = [p for k in a for p, _ in a[k]]
        self.assertEqual(len(seen), len(set(seen)))

    def test_summary_counts_abnormal_called_normal(self):
        s = droppings.summary([("healthy", "healthy"), ("cocci", "healthy"), ("salmo", "ncd"), ("healthy", "salmo")])
        self.assertEqual((s["abnormalCalledNormal"], s["abnormal"], s["normalCalledAbnormal"], s["normal"]), (1, 2, 1, 2))
        self.assertEqual(s["accuracy"], 0.25)


if __name__ == "__main__":
    unittest.main()
