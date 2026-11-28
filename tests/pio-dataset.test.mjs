import test from "node:test";
import assert from "node:assert/strict";
import { chooseSplit, labelledPictures, pioPictureInfo, yoloBirdCount } from "../lib/pio-dataset-rules.mjs";

test("pio: one bird per well-formed YOLO line", () => {
  assert.equal(yoloBirdCount("0 0.5 0.5 0.1 0.1\n0 0.2 0.3 0.05 0.04\r\n\n"), 2);
  assert.equal(yoloBirdCount("0 0.5 0.5 0.1\nchicken 0.1 0.1 0.1 0.1\n0 1.7 0.5 0.1 0.1\n0 0.5 0.5 0.1 0.1 0.93"), 1, "short, named, out-of-range lines are not birds; a score column is fine");
  assert.equal(yoloBirdCount(""), 0);
  assert.equal(yoloBirdCount(null), 0);
});

test("pio: pictures are paired with their label files by split", () => {
  const listing = [
    "data/classes.txt", "data/dataset.yaml",
    "data/images/train/C-W1-0001.jpg", "data/labels/train/C-W1-0001.txt",
    "data/images/train/C-W1-0002.jpg",
    "data/labels/train/C-W1-0099.txt",
    "data/images/val/P-W4-0010.jpg", "data/labels/val/P-W4-0010.txt",
    String.raw`data\images\test\C-W6-0003.JPG`, String.raw`data\labels\test\C-W6-0003.txt`,
  ];
  const by = labelledPictures(listing);
  assert.deepEqual(Object.keys(by).sort(), ["test", "train", "val"]);
  assert.deepEqual(by.train, [{ file: "C-W1-0001.jpg", image: "data/images/train/C-W1-0001.jpg", label: "data/labels/train/C-W1-0001.txt" }]);
  assert.equal(by.test[0].image, "data/images/test/C-W6-0003.JPG");
  assert.equal(chooseSplit(by).name, "test", "a held-out split is preferred");
  assert.equal(chooseSplit({ train: by.train }).name, "all");
  assert.equal(chooseSplit(by, "all").pictures.length, 3);
  assert.throws(() => chooseSplit(by, "holdout"), /No "holdout" split/);
});

test("pio: house and week come from the file name", () => {
  assert.deepEqual(pioPictureInfo("C-W1-0001.jpg"), { house: "commercial", week: 1 });
  assert.deepEqual(pioPictureInfo("P-W6-0420.jpg"), { house: "prototype", week: 6 });
  assert.deepEqual(pioPictureInfo("other.jpg"), { house: null, week: null });
});
