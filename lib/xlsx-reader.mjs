// A small, defensive .xlsx reader: cell values only (the cached results of formulas, never formulas run, no macros, no
// external links followed). Meant for files from outside (for example the Statistical Service's workbooks), so it
// refuses anything unusual instead of trying hard: size caps against zip bombs, only "stored" and "deflate" entries,
// no XML entity expansion beyond the five standard ones and numeric references.
// Decompression is passed in, so the same code runs in the browser (DecompressionStream) and in Node tests (zlib).

export const LIMITS = { fileBytes: 10 * 1024 * 1024, entries: 4000, entryBytes: 40 * 1024 * 1024, totalBytes: 160 * 1024 * 1024 };

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const utf8 = new TextDecoder("utf-8");

/** The zip's directory: name -> how to get its bytes. Throws a plain-language Error on anything unexpected. */
export function zipEntries(bytes) {
  if (!(bytes instanceof Uint8Array)) throw new Error("Not a file.");
  if (bytes.length > LIMITS.fileBytes) throw new Error("The file is larger than 10 MB.");
  if (bytes.length < 22 || u32(bytes, 0) !== 0x04034b50) throw new Error("This is not an Excel .xlsx file. (Older .xls files: open in Excel and save as .xlsx.)");
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (u32(bytes, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("The file is damaged (no zip directory).");
  const count = u16(bytes, eocd + 10), dirOffset = u32(bytes, eocd + 16);
  if (count > LIMITS.entries) throw new Error("The file has too many parts.");
  const entries = new Map();
  let p = dirOffset, total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > bytes.length || u32(bytes, p) !== 0x02014b50) throw new Error("The file is damaged (zip directory).");
    const flags = u16(bytes, p + 8), method = u16(bytes, p + 10), csize = u32(bytes, p + 20), size = u32(bytes, p + 24);
    const nameLen = u16(bytes, p + 28), extraLen = u16(bytes, p + 30), commentLen = u16(bytes, p + 32), local = u32(bytes, p + 42);
    const name = utf8.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (flags & 1) throw new Error("The file is password-protected.");
    if (method !== 0 && method !== 8) throw new Error("The file uses an unsupported compression.");
    if (size > LIMITS.entryBytes || csize > bytes.length) throw new Error("A part of the file is too large.");
    total += size;
    if (total > LIMITS.totalBytes) throw new Error("The file expands to more than 160 MB.");
    if (local + 30 > bytes.length || u32(bytes, local) !== 0x04034b50) throw new Error("The file is damaged (zip entry).");
    const start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
    entries.set(name, { method, size, data: bytes.subarray(start, start + csize) });
  }
  return entries;
}

function decodeXml(s) {
  return s.replace(/&(amp|lt|gt|quot|apos|#\d{1,7}|#x[0-9a-fA-F]{1,6});/g, (_, e) => e === "amp" ? "&" : e === "lt" ? "<" : e === "gt" ? ">" : e === "quot" ? '"' : e === "apos" ? "'"
    : String.fromCodePoint(Math.min(0x10ffff, e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))));
}
const textOf = (xml) => decodeXml([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? decodeXml(m[1]) : null; };

/**
 * Opens a workbook. inflateRaw(bytes, expectedSize) must return the decompressed bytes (and refuse more than expected).
 * Returns { sheetNames, sheet(name) -> Map("A1" -> text) }.
 */
export async function readWorkbook(bytes, inflateRaw) {
  const entries = zipEntries(bytes);
  const read = async (name) => {
    const e = entries.get(name);
    if (!e) return null;
    const out = e.method === 0 ? e.data : await inflateRaw(e.data, e.size);
    if (out.length > LIMITS.entryBytes) throw new Error("A part of the file is too large.");
    return utf8.decode(out);
  };
  const workbook = await read("xl/workbook.xml");
  const relsXml = await read("xl/_rels/workbook.xml.rels");
  if (!workbook || !relsXml) throw new Error("This .xlsx file has no workbook inside.");
  const rels = new Map([...relsXml.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], "Id"), attr(m[0], "Target")]));
  const sheets = [...workbook.matchAll(/<sheet\b[^>]*>/g)].map((m) => {
    const target = rels.get(attr(m[0], "r:id")) ?? "";
    const path = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
    return { name: attr(m[0], "name") ?? "", path };
  });
  const sharedXml = await read("xl/sharedStrings.xml");
  const shared = sharedXml ? [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1])) : [];
  const cache = new Map();
  return {
    sheetNames: sheets.map((s) => s.name),
    async sheet(name) {
      if (cache.has(name)) return cache.get(name);
      const s = sheets.find((x) => x.name === name);
      const xml = s ? await read(s.path) : null;
      const cells = new Map();
      if (xml) for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(m[1], "r"); if (!ref) continue;
        const type = attr(m[1], "t"), body = m[2] ?? "";
        const v = body.match(/<v>([\s\S]*?)<\/v>/);
        let value = "";
        if (type === "s") value = v ? shared[Number(v[1])] ?? "" : "";
        else if (type === "inlineStr") value = textOf(body);
        else value = v ? decodeXml(v[1]) : "";
        if (value !== "") cells.set(ref, value);
      }
      cache.set(name, cells);
      return cells;
    },
  };
}

/** Column letters for a 0-based index, and the reverse. */
export const colName = (i) => { let s = ""; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
export const splitRef = (ref) => { const m = /^([A-Z]+)(\d+)$/.exec(ref); return m ? { col: m[1], row: Number(m[2]) } : null; };

/** Browser decompression with a hard cap (DecompressionStream "deflate-raw"). */
export async function browserInflateRaw(data, expected) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const parts = []; let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > Math.min(expected + 1024, LIMITS.entryBytes)) { await reader.cancel(); throw new Error("A part of the file expands beyond its stated size."); }
    parts.push(value);
  }
  const out = new Uint8Array(length); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
