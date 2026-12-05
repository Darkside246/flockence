// Flockence 2.0 Phase 7b (directive §13, KI-10): what is already recorded for a flock on a day, so a form can say so
// before the farmer records the same thing again from another page (Record activity, the daily flock check, the flock
// page, Feed used). These are previously recorded values, shown as information. They never prefill today's count.

const whole = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const kg = (n) => `${Math.round(n * 1000) / 1000} kg`;

/** Sum the rows already saved for one flock and day. Unknown or missing rows count as nothing recorded. */
export function summarizeDay({ losses = [], feed = [], eggs = [], weights = [] } = {}) {
  const died = losses.filter((r) => r.kind !== "CULLED").reduce((s, r) => s + whole(r.quantity), 0);
  const culled = losses.filter((r) => r.kind === "CULLED").reduce((s, r) => s + whole(r.quantity), 0);
  const feedKg = feed.reduce((s, r) => s + whole(r.quantityKg), 0);
  return {
    losses: { died, culled, entries: losses.length },
    feed: { kg: Math.round(feedKg * 1000) / 1000, entries: feed.length },
    eggs: { total: eggs.length ? eggs.reduce((s, r) => s + whole(r.totalEggs), 0) : null, entries: eggs.length },
    weights: { entries: weights.length },
  };
}

/**
 * One sentence about what is already recorded that the given activity would repeat, or null when nothing is.
 * type: MORTALITY | FEED | EGGS | WEIGHT | DAILY_CHECK.
 */
export function dayRecordsNotice(summary, type, date) {
  if (!summary) return null;
  const on = date ? ` on ${date}` : " on this day";
  const parts = [];
  const { losses, feed, eggs, weights } = summary;
  if ((type === "MORTALITY" || type === "DAILY_CHECK") && losses.entries > 0) {
    const what = [losses.died ? plural(losses.died, "bird") + " died" : "", losses.culled ? plural(losses.culled, "bird") + " culled" : ""].filter(Boolean).join(" and ");
    parts.push(`${what || "losses"} (${plural(losses.entries, "record")})`);
  }
  if ((type === "FEED" || type === "DAILY_CHECK") && feed.entries > 0) parts.push(`${kg(feed.kg)} of feed put out (${plural(feed.entries, "record")})`);
  if ((type === "EGGS") && eggs.entries > 0) parts.push(`an egg collection of ${plural(eggs.total ?? 0, "egg")}`);
  if ((type === "WEIGHT" || type === "DAILY_CHECK") && weights.entries > 0) parts.push(plural(weights.entries, "weight record"));
  if (!parts.length) return null;
  const tail = type === "EGGS"
    ? " Saving again replaces that day's collection."
    : type === "WEIGHT"
      ? " Saving again updates the matching record."
      : type === "FEED" && feed.entries > 0
        ? " Record only feed not already counted."
        : " Record only birds not already counted.";
  return `Already recorded for this flock${on}: ${parts.join("; ")}.${type === "DAILY_CHECK" ? " Enter only what is not recorded yet." : tail}`;
}
