// Quick log: turn a typed or spoken farm note into PROPOSED records. Pure, no database, no clock.
//
// Directive §28: language understanding only proposes. Nothing here saves anything. Every proposal is shown to the
// person, who checks it, and is then saved through the same route as the manual form (mortality, egg collection,
// feed usage, weights, expenses), with that route's own validation, permissions and retry safety.
// A number the note does not contain is never filled in: it is listed under `missing`.

const WORD_NUMBERS = Object.freeze({
  zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, dozen: 12,
});
const NUM = String.raw`(\d+(?:[.,]\d+)?|zero|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|hundred|dozen)`;

/** "12", "1,200", "2.5", "three" → number; null when it is not a number. */
export function toNumber(token) {
  if (token == null) return null;
  const t = String(token).trim().toLowerCase();
  if (t in WORD_NUMBERS) return WORD_NUMBERS[t];
  // 1,200 is a thousands separator; 2,5 is a decimal comma.
  const n = /^\d{1,3}(,\d{3})+$/.test(t) ? Number(t.replaceAll(",", "")) : Number(t.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
const whole = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : null);

function clauses(text) {
  return String(text)
    .replace(/\s+/g, " ")
    .split(/\.(?=\s|$)|[;\n!?]+|\s+(?:and then|then|also)\s+|,\s*and\s+|\s+and\s+(?=\S+\s+(?:died|dead|culled|missing|bags?|kg|eggs?)\b)/i)
    .map((c) => c.trim())
    .filter(Boolean);
}

/** Which flock a clause means: a flock named in the note, else the only active flock that fits the record type. */
export function matchFlock(text, flocks, productionType = null) {
  const active = flocks.filter((f) => f.status === "ACTIVE" || f.status == null);
  const lower = ` ${String(text).toLowerCase()} `;
  const named = active.filter((f) => f.name && lower.includes(` ${f.name.toLowerCase()}`) || (f.house && lower.includes(` ${String(f.house).toLowerCase()} `)));
  const pool = named.length ? named : active;
  const fitting = productionType ? pool.filter((f) => f.productionType === productionType) : pool;
  return fitting.length === 1 ? fitting[0].id : null;
}

export function noteDate(text, today) {
  if (/\byesterday\b/i.test(text)) {
    const d = new Date(today + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  return today;
}

const LOSS = [
  { kind: "CULLED", re: new RegExp(String.raw`\b${NUM}\s+(?:birds?\s+|chickens?\s+|hens?\s+|broilers?\s+)?(?:were\s+)?culled\b|\bculled\s+${NUM}\b`, "i") },
  { kind: "MISSING", re: new RegExp(String.raw`\b${NUM}\s+(?:birds?\s+|chickens?\s+|hens?\s+|broilers?\s+)?(?:are\s+|were\s+|went\s+)?missing\b|\bmissing\s+${NUM}\b`, "i") },
  { kind: "DIED", re: new RegExp(String.raw`\b${NUM}\s+(?:birds?\s+|chickens?\s+|hens?\s+|broilers?\s+|chicks?\s+)?(?:have\s+|were\s+found\s+)?(?:died|dead|deaths?|mortalit(?:y|ies))\b|\b(?:lost|found)\s+${NUM}\s+(?:dead\s+)?(?:birds?|chickens?|hens?|broilers?|chicks?)?\b|\b(?:mortality|deaths?)\s*(?:of|:|was|were)?\s*${NUM}\b`, "i") },
];

function lossIn(clause) {
  for (const { kind, re } of LOSS) {
    const m = clause.match(re);
    if (!m) continue;
    const quantity = whole(toNumber(m.slice(1).find((g) => g !== undefined)));
    if (quantity === null || quantity === 0) continue;
    const why = clause.match(/\b(?:from|due to|because of|cause[d]?\s*(?:by)?:?|of)\s+([a-z][a-z \-]{2,60})$/i);
    return { kind, quantity, reason: why && !/^\d/.test(why[1]) && !/\b(birds?|chickens?|hens?)\b$/i.test(why[1].trim()) ? why[1].trim() : null };
  }
  return null;
}

const DEFECTS = Object.freeze({ broken: "brokenEggs", cracked: "crackedEggs", dirty: "dirtyEggs", floor: "floorEggs", rejected: "rejectedEggs", spoilt: "rejectedEggs", spoiled: "rejectedEggs", damaged: "rejectedEggs", bad: "rejectedEggs" });

function eggsIn(note) {
  if (!/\beggs?\b|\btrays?\b/i.test(note)) return null;
  const out = { totalEggs: null, brokenEggs: 0, crackedEggs: 0, dirtyEggs: 0, floorEggs: 0, rejectedEggs: 0 };
  let found = false;
  for (const m of note.matchAll(new RegExp(String.raw`\b${NUM}\s+(?:eggs?\s+)?(?:were\s+|are\s+)?(broken|cracked|dirty|floor|rejected|spoilt|spoiled|damaged|bad)\b`, "gi"))) {
    const n = whole(toNumber(m[1]));
    if (n === null) continue;
    out[DEFECTS[m[2].toLowerCase()]] += n;
    found = true;
  }
  const total = note.match(new RegExp(String.raw`\b(?:collected|gathered|picked(?:\s+up)?|got|total(?:\s+of)?)\s+${NUM}\s+(?:good\s+)?eggs?\b|\b${NUM}\s+eggs?\s+(?:collected|gathered|today|in total|total)\b|\beggs?\s*(?:collected|today)?\s*[:=]?\s*${NUM}\b`, "i"));
  const trays = note.match(new RegExp(String.raw`\b${NUM}\s+trays?\b(?:\s+of\s+(\d+))?`, "i"));
  if (total) {
    out.totalEggs = whole(toNumber(total.slice(1).find((g) => g !== undefined)));
    found = true;
  } else if (trays) {
    const perTray = trays[2] ? Number(trays[2]) : null;
    out.trays = whole(toNumber(trays[1]));
    out.eggsPerTray = perTray;
    if (perTray && out.trays !== null) out.totalEggs = out.trays * perTray;
    found = true;
  }
  return found ? out : null;
}

function feedIn(clause) {
  if (/\b(bought|purchased|delivered|received)\b/i.test(clause)) return null; // a purchase, not feed put out
  const m = clause.match(new RegExp(String.raw`\b${NUM}\s*(kg|kgs|kilos?|kilograms?|g|grams?|lbs?|pounds?|bags?|sacks?)\b(?:\s+of)?\s*([a-z][a-z \-]{0,40})?`, "i"));
  if (!m) return null;
  const words = (m[3] ?? "").toLowerCase();
  if (!/\bfeed|mash|pellets?|crumbles?|starter|grower|finisher|layer|broiler\b/i.test(clause) && !/\b(fed|feed|used|gave|put out|consumed)\b/i.test(clause)) return null;
  if (/\b(weigh|weight|average|avg)\b/i.test(clause)) return null;
  const amount = toNumber(m[1]);
  if (!(amount > 0)) return null;
  const u = m[2].toLowerCase();
  const unit = u.startsWith("kg") || u.startsWith("kilo") ? "KG" : u.startsWith("lb") || u.startsWith("pound") ? "LB" : u.startsWith("bag") || u.startsWith("sack") ? "BAG" : "G";
  const feedName = words.replace(/\b(of|to|for|the|in|house|pen|today|yesterday|and)\b.*$/, "").trim() || null;
  return { amount, unit, feedName };
}

function weightIn(clause) {
  if (!/\b(weigh|weighed|weight|average|avg)\b/i.test(clause)) return null;
  const w = clause.match(/(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilos?|g|grams?|lbs?|pounds?)\b/i);
  if (!w) return null;
  let kg = toNumber(w[1]);
  const u = w[2].toLowerCase();
  if (u.startsWith("g")) kg = kg / 1000;
  else if (u.startsWith("lb") || u.startsWith("pound")) kg = kg * 0.45359237;
  if (!(kg > 0)) return null;
  const n = clause.match(new RegExp(String.raw`\b(?:weighed|weigh)\s+${NUM}\s+(?:birds?|chickens?|hens?|broilers?)|\b${NUM}\s+(?:birds?|chickens?|hens?|broilers?)\s+weighed`, "i"));
  return { avgWeightKg: Math.round(kg * 1000) / 1000, quantity: n ? whole(toNumber(n.slice(1).find((g) => g !== undefined))) : null };
}

const EXPENSE_CATEGORIES = [
  ["Utilities", /\b(electric|electricity|power|water bill|gas|fuel|diesel|petrol)\b/i],
  ["Veterinary", /\b(vet|vaccine|vaccines|medicine|medication|drugs?|antibiotics?|vitamins?)\b/i],
  ["Labour", /\b(wages?|salary|labou?r|worker|helper)\b/i],
  ["Repairs", /\b(repair|fix|maintenance|parts?)\b/i],
  ["Bedding", /\b(shavings|bedding|litter)\b/i],
  ["Transport", /\b(transport|delivery|truck|taxi)\b/i],
];
function expenseIn(clause) {
  if (/\b(bought|purchased|paid for)\b/i.test(clause) && /\b(feed|mash|pellets?|crumbles?|starter|grower|finisher)\b/i.test(clause)) return { feedPurchase: true };
  const m = clause.match(/\b(?:paid|spent|spend|cost|bought)\s+(?:[$€£₦]|bbd\s*|usd\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:dollars?|bbd|usd)?\s+(?:on|for)\s+(.{2,80})$/i)
    ?? clause.match(/\b(?:paid|spent)\s+(?:for\s+)?(.{2,60}?)\s+(?:[$€£₦])?(\d+(?:[.,]\d{1,2})?)\b/i);
  if (!m) return null;
  const [amountText, what] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
  if (/\bfeed|mash|pellets?\b/i.test(what)) return { feedPurchase: true };
  const amount = toNumber(amountText);
  if (!(amount > 0)) return null;
  const description = what.replace(/\s+(today|yesterday)$/i, "").trim();
  const category = EXPENSE_CATEGORIES.find(([, re]) => re.test(description))?.[0] ?? "Other";
  return { amount: Math.round(amount * 100) / 100, description: description.charAt(0).toUpperCase() + description.slice(1), category };
}

/**
 * @param {string} text the note as typed or transcribed
 * @param {{ today: string, flocks?: Array<{id:string,name:string,productionType:"BROILER"|"LAYER"|null,status?:string,house?:string|null}>, feeds?: Array<{id:string,name:string}> }} ctx
 * @returns {{ entries: object[], unparsed: string[], notes: string[] }}
 */
export function parseFarmNote(text, { today, flocks = [], feeds = [] }) {
  const note = String(text ?? "").trim().slice(0, 2000);
  const entries = [];
  const unparsed = [];
  const notes = [];
  if (!note) return { entries, unparsed, notes };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today))) throw new Error("today must be a YYYY-MM-DD farm date");
  const date = noteDate(note, today);
  const proposal = (type, fields, source, productionType = null) => {
    const flockId = type === "EXPENSE" ? null : matchFlock(source, flocks, productionType) ?? matchFlock(note, flocks, productionType);
    const missing = [];
    if (type !== "EXPENSE" && !flockId) missing.push("flock");
    return { type, date, flockId, ...fields, text: source, status: "PROPOSED", source: "rules", missing };
  };

  const eggs = eggsIn(note);
  const eggClauses = new Set();
  for (const c of clauses(note)) {
    if (/\beggs?\b|\btrays?\b/i.test(c) || (eggs && Object.keys(DEFECTS).some((d) => new RegExp(`\\b${d}\\b`, "i").test(c)) && !lossIn(c))) { eggClauses.add(c); continue; }
    const loss = lossIn(c);
    if (loss) { entries.push(proposal("MORTALITY", loss, c)); continue; }
    const weight = weightIn(c);
    if (weight) {
      const p = proposal("WEIGHT", weight, c);
      if (weight.quantity === null) p.missing.push("birds weighed");
      entries.push(p);
      continue;
    }
    const expense = expenseIn(c);
    if (expense?.feedPurchase) { unparsed.push(c); notes.push("Feed purchases are recorded under Finances, feed purchases, so the bag weight and price are kept."); continue; }
    if (expense) { entries.push(proposal("EXPENSE", expense, c)); continue; }
    const feed = feedIn(c);
    if (feed) {
      const lower = (feed.feedName ?? c).toLowerCase();
      const product = feeds.find((f) => lower.includes(f.name.toLowerCase()) || f.name.toLowerCase().includes(lower));
      entries.push(proposal("FEED", { amount: feed.amount, unit: feed.unit, feedProductId: product?.id ?? null, feedName: feed.feedName }, c));
      continue;
    }
    if (/\bwater\b/i.test(c)) { unparsed.push(c); notes.push("Water is recorded from meter or tank readings on the daily round, so it is not taken from a note."); continue; }
    unparsed.push(c);
  }
  if (eggs) {
    const p = proposal("EGGS", eggs, [...eggClauses].join(". ") || note, "LAYER");
    if (eggs.totalEggs === null) p.missing.push(eggs.trays != null ? "eggs per tray" : "total eggs collected");
    const defects = eggs.brokenEggs + eggs.crackedEggs + eggs.dirtyEggs + eggs.floorEggs + eggs.rejectedEggs;
    if (eggs.totalEggs !== null && defects > eggs.totalEggs) p.missing.push("a total at least as large as the damaged eggs");
    entries.unshift(p);
  }
  return { entries, unparsed, notes: [...new Set(notes)] };
}

/** Saleable eggs from a proposal: everything collected that was not marked damaged, dirty or floor. null if unknown. */
export function saleableFromProposal(p) {
  if (p?.totalEggs == null) return null;
  const s = p.totalEggs - (p.brokenEggs ?? 0) - (p.crackedEggs ?? 0) - (p.dirtyEggs ?? 0) - (p.floorEggs ?? 0) - (p.rejectedEggs ?? 0);
  return s >= 0 ? s : null;
}
