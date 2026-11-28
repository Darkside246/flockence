/**
 * PIO (Poultry Image Observations, Zenodo 10.5281/zenodo.16686320, CC BY 4.0): 1,487 broiler pictures from a commercial
 * house and a prototype house in Panama, weeks 1 to 6, with one YOLO label file per picture (one line per boxed bird).
 * The archive holds data/images/<split>/<name>.jpg and data/labels/<split>/<name>.txt. Pure helpers, tested.
 */
export const PIO_RECORD = "10.5281/zenodo.16686320";
export const PIO_URL = "https://zenodo.org/records/16686320/files/data.rar?download=1";
export const PIO_SIZE = 1523257163;
export const PIO_CREDIT = "PIO: A Large-Scale Dataset for Broiler Chicken Detection under Real Poultry Farming Conditions, Scientific Data 13, 801 (2026), doi:10.5281/zenodo.16686320, CC BY 4.0";

/** Birds boxed in one YOLO label file: one well-formed line per bird ("class cx cy w h", values 0 to 1). */
export function yoloBirdCount(text) {
  return String(text ?? "").split(/\r?\n/).filter((line) => {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 5 || !/^\d+$/.test(parts[0])) return false;
    return parts.slice(1, 5).every((v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 1.0001; });
  }).length;
}

/**
 * From the archive's file list, the labelled pictures in each split: { split: [{ file, image, label }] }. A picture
 * without a label file (or the reverse) is left out.
 */
export function labelledPictures(paths) {
  const images = new Map(), labels = new Map();
  for (const raw of paths) {
    const p = String(raw).replace(/\\/g, "/");
    const m = p.match(/(?:^|\/)(images|labels)\/([^/]+)\/([^/]+)\.(jpe?g|png|txt)$/i);
    if (!m) continue;
    const [, kind, split, name, ext] = m;
    const key = split.toLowerCase() + "/" + name;
    if (kind.toLowerCase() === "images" && ext.toLowerCase() !== "txt") images.set(key, { split: split.toLowerCase(), file: `${name}.${ext}`, image: p });
    if (kind.toLowerCase() === "labels" && ext.toLowerCase() === "txt") labels.set(key, p);
  }
  const out = {};
  for (const [key, img] of [...images].sort(([a], [b]) => a.localeCompare(b))) {
    const label = labels.get(key);
    if (!label) continue;
    (out[img.split] ??= []).push({ file: img.file, image: img.image, label });
  }
  return out;
}

/** The split to measure on: a held-out split when the archive has one, else every labelled picture. */
export function chooseSplit(bySplit, wanted) {
  const names = Object.keys(bySplit);
  if (wanted) {
    if (wanted === "all") return { name: "all", pictures: names.flatMap((n) => bySplit[n]) };
    if (!bySplit[wanted]) throw new Error(`No "${wanted}" split. The archive has: ${names.join(", ") || "none"}.`);
    return { name: wanted, pictures: bySplit[wanted] };
  }
  for (const name of ["test", "val", "valid", "validation"]) if (bySplit[name]?.length) return { name, pictures: bySplit[name] };
  return { name: "all", pictures: names.flatMap((n) => bySplit[n]) };
}

/** Commercial (C-) or prototype (P-) house, and the week (W1 to W6), from PIO's file names, for the report. */
export function pioPictureInfo(file) {
  const m = String(file).match(/^([CP])-W(\d)-/i);
  return m ? { house: m[1].toUpperCase() === "C" ? "commercial" : "prototype", week: Number(m[2]) } : { house: null, week: null };
}
