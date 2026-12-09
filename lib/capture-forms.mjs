// Published form definitions for WhatsApp capture through Oriya's Operator Mode (docs/whatsapp-capture/HANDOVER_PROMPT.md).
// One set of rules: Oriya asks the questions these definitions describe; Flockence checks and saves. Each field is
// REQUIRED (the farmer must say it), OPTIONAL (may be skipped), LOOKUP (picked from this farm's own records) or, in
// `derived`, worked out by Flockence and never typed. Field rules mirror the app route named in `route`.

export const LOSS_KINDS = ["DIED", "CULLED", "MISSING"];
export const DISPOSAL_METHODS = ["BURIED", "BURNED", "COMPOSTED", "RENDERED", "COLLECTED"];
export const FEED_UNITS = ["BAG", "KG", "G", "LB", "MEASURE"];
export const WATER_KINDS = ["METER", "TANK"];
export const EGG_SAVE_MODES = ["ADD", "REPLACE"];
/** Egg kinds other than saleable, named as validateEggCollectionInput (lib/poultry-metrics.mjs) names them. */
export const EGG_OTHER_KINDS = Object.freeze([
  ["dirtyEggs", "dirty eggs"], ["crackedEggs", "cracked eggs"], ["brokenEggs", "broken eggs"],
  ["floorEggs", "floor eggs"], ["rejectedEggs", "rejected eggs"], ["householdEggs", "eggs kept for the house"],
  ["hatchingEggs", "eggs set for hatching"],
]);

export const CAPTURE_FORMS = Object.freeze([
  {
    id: "mortality", version: 1, name: "Birds lost", route: "/api/mortality",
    fields: [
      { key: "batchId", type: "FLOCK", class: "LOOKUP", required: true, prompt: "Which flock?" },
      { key: "date", type: "DATE", class: "REQUIRED", required: true, suggest: "TODAY", prompt: "Which day was it? (today unless you say otherwise)" },
      { key: "quantity", type: "INTEGER", class: "REQUIRED", required: true, min: 1, prompt: "How many birds?" },
      { key: "kind", type: "CHOICE", class: "OPTIONAL", required: false, choices: LOSS_KINDS, default: "DIED", prompt: "Did they die, were they culled, or are they missing?" },
      { key: "reason", type: "TEXT", class: "OPTIONAL", required: false, max: 120, prompt: "What was the main reason? Say it in your own words, or skip." },
      { key: "disposal", type: "CHOICE", class: "OPTIONAL", required: false, choices: DISPOSAL_METHODS, prompt: "How were the dead birds disposed of? You can skip this." },
      { key: "notes", type: "TEXT", class: "OPTIONAL", required: false, max: 1000, prompt: "Anything else to note? You can skip this." },
    ],
    derived: [
      { key: "liveBirdsBefore", label: "Birds in the flock before" },
      { key: "liveBirdsAfter", label: "Birds in the flock after" },
    ],
  },
  {
    id: "feed-usage", version: 1, name: "Feed used", route: "/api/feed-usage",
    fields: [
      { key: "batchId", type: "FLOCK", class: "LOOKUP", required: true, prompt: "Which flock was fed?" },
      { key: "date", type: "DATE", class: "REQUIRED", required: true, suggest: "TODAY", prompt: "Which day? (today unless you say otherwise)" },
      { key: "feedProductId", type: "FEED", class: "LOOKUP", required: false, prompt: "Which feed? You can skip this if you are not sure." },
      { key: "amount", type: "NUMBER", class: "REQUIRED", required: true, min: 0, exclusiveMin: true, max: 100000, prompt: "How much feed was used?" },
      { key: "unit", type: "CHOICE", class: "REQUIRED", required: true, choices: FEED_UNITS, prompt: "In bags, kg, grams, pounds or one of your measures?" },
      { key: "measureId", type: "MEASURE", class: "LOOKUP", required: false, requiredWhen: { key: "unit", equals: "MEASURE" }, prompt: "Which measure did you use?" },
      { key: "notes", type: "TEXT", class: "OPTIONAL", required: false, max: 300, prompt: "Anything else to note? You can skip this." },
    ],
    derived: [
      { key: "quantityKg", label: "Feed in kilograms" },
    ],
  },
  {
    // Saleable eggs are the total less every other kind the farmer names (plain arithmetic, shown before YES). All
    // saleable eggs are saved as Ungraded; a size split is done in the app. Live hens come from the flock ledger (D-17).
    // A second collection for the same flock and day REPLACES the first (app route), so check warns about it.
    id: "egg-collection", version: 1, name: "Eggs collected", route: "/api/egg-collections",
    fields: [
      { key: "batchId", type: "FLOCK", class: "LOOKUP", required: true, filter: "LAYER", prompt: "Which layer flock?" },
      { key: "date", type: "DATE", class: "REQUIRED", required: true, suggest: "TODAY", prompt: "Which day? (today unless you say otherwise)" },
      { key: "totalEggs", type: "INTEGER", class: "REQUIRED", required: true, min: 0, prompt: "How many eggs were collected in total?" },
      ...EGG_OTHER_FIELDS(),
      // Asked only when eggs are already recorded for that flock and day (check lists it as missing then). Never guessed:
      // ADD puts these eggs on top of the day's record and keeps its size split; REPLACE makes these the day's figures.
      { key: "mode", type: "CHOICE", class: "OPTIONAL", required: false, choices: EGG_SAVE_MODES, askWhen: "EXISTING_RECORD", prompt: "Eggs are already recorded for that day. Add these to them, or replace them?" },
      { key: "averageEggWeightG", type: "NUMBER", class: "OPTIONAL", required: false, min: 0, exclusiveMin: true, max: 200, prompt: "Average egg weight in grams, if you weighed some. You can skip this." },
      { key: "notes", type: "TEXT", class: "OPTIONAL", required: false, max: 1000, prompt: "Anything else to note? You can skip this." },
    ],
    derived: [
      { key: "saleableEggs", label: "Saleable eggs" },
      { key: "liveHens", label: "Live hens that day" },
    ],
  },
  {
    id: "water-reading", version: 1, name: "Water meter or tank reading", route: "/api/water-readings",
    fields: [
      { key: "source", type: "WATER_SOURCE", class: "REQUIRED", required: true, max: 80, prompt: "Which meter or tank?" },
      { key: "kind", type: "CHOICE", class: "REQUIRED", required: true, choices: WATER_KINDS, prompt: "Is it a meter or a tank?" },
      { key: "readingL", type: "NUMBER", class: "REQUIRED", required: true, min: 0, max: 100000000, prompt: "What does it read, in litres?" },
      { key: "addedL", type: "NUMBER", class: "OPTIONAL", required: false, min: 0, max: 10000000, onlyWhen: { key: "kind", equals: "TANK" }, prompt: "Litres added to the tank since the last reading? You can skip this." },
      { key: "otherUseL", type: "NUMBER", class: "OPTIONAL", required: false, min: 0, max: 10000000, onlyWhen: { key: "kind", equals: "TANK" }, prompt: "Litres taken out for other uses (cleaning, spraying)? You can skip this." },
      { key: "readAt", type: "DATETIME", class: "OPTIONAL", required: false, suggest: "NOW", prompt: "When was it read? (now unless you say otherwise)" },
      { key: "batchId", type: "FLOCK", class: "LOOKUP", required: false, prompt: "Which flock drinks from it? You can skip this." },
      { key: "notes", type: "TEXT", class: "OPTIONAL", required: false, max: 300, prompt: "Anything else to note? You can skip this." },
    ],
    derived: [
      { key: "usedSinceLastL", label: "Water used since the last reading" },
    ],
  },
]);

/** The egg kinds other than saleable, as the app's collection form has them; skipped means none. */
function EGG_OTHER_FIELDS() {
  return EGG_OTHER_KINDS.map(([key, words]) => ({
    key, type: "INTEGER", class: "OPTIONAL", required: false, min: 0, default: 0, prompt: `How many ${words}? Skip or say 0 if none.`,
  }));
}

/**
 * The day's figures after ADDING a later collection to the one already recorded: every count summed, the existing size
 * split kept as it is, and the new saleable eggs put under Ungraded. Returns null when the new eggs do not add up.
 * existing: { totalEggs, saleableEggs, <each other kind>, grades: [{ grade, quantity }] }; added: checked values.
 */
export function addEggsToDay(existing, added) {
  const addedSaleable = saleableEggs(added);
  if (addedSaleable == null) return null;
  const day = { totalEggs: existing.totalEggs + added.totalEggs, saleableEggs: existing.saleableEggs + addedSaleable };
  for (const [key] of EGG_OTHER_KINDS) day[key] = (existing[key] ?? 0) + (Number.isSafeInteger(added[key]) ? added[key] : 0);
  const grades = new Map((existing.grades ?? []).map((g) => [g.grade, g.quantity]));
  grades.set("UNGRADED", (grades.get("UNGRADED") ?? 0) + addedSaleable);
  day.grades = [...grades].map(([grade, quantity]) => ({ grade, quantity }));
  return day;
}

/** Saleable eggs = total less every other kind, or null when they add up to more than the total. */
export function saleableEggs(values) {
  if (!Number.isSafeInteger(values.totalEggs)) return null;
  const others = EGG_OTHER_KINDS.reduce((sum, [key]) => sum + (Number.isSafeInteger(values[key]) ? values[key] : 0), 0);
  const saleable = values.totalEggs - others;
  return saleable >= 0 ? saleable : null;
}

export function captureForm(id, version) {
  return CAPTURE_FORMS.find((form) => form.id === id && (version === undefined || form.version === version)) ?? null;
}

/** The definitions with this farm's own choices filled in. Never an internal record shown without a friendly name. */
export function formsForFarm(context) {
  const pick = (type) => {
    if (type === "FLOCK") return context.flocks.map((f) => ({ value: f.id, label: f.label, layer: Boolean(f.layer) }));
    if (type === "LAYER_FLOCK") return context.flocks.filter((f) => f.layer).map((f) => ({ value: f.id, label: f.label }));
    if (type === "WATER_SOURCE") return (context.waterSources ?? []).map((w) => ({ value: w.source, label: w.source, kind: w.kind }));
    if (type === "FEED") return context.feeds.map((f) => ({ value: f.id, label: f.label }));
    if (type === "MEASURE") return context.measures.map((m) => ({ value: m.id, label: m.label }));
    return undefined;
  };
  return CAPTURE_FORMS.map((form) => ({
    ...form,
    fields: form.fields.map((field) => {
      const options = pick(field.type === "FLOCK" && field.filter === "LAYER" ? "LAYER_FLOCK" : field.type);
      return options ? { ...field, options } : field;
    }),
  }));
}

const CALENDAR = /^\d{4}-\d{2}-\d{2}$/;
function realCalendarDate(value) {
  if (typeof value !== "string" || !CALENDAR.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Checks the farmer's answers against a form, without touching the database. Unknown fields are refused (a typo must
 * show). Returns the cleaned values, each field's problem in plain words, and which required answers are still missing.
 * Context: { flocks: [{ id, layer? }], feeds, measures: [{ id }], today: "YYYY-MM-DD" in the farm's time zone,
 * now?: ISO instant (defaults to the clock) }.
 */
export function checkCaptureValues(form, values, context) {
  const errors = {};
  const clean = {};
  const missing = [];
  const input = values && typeof values === "object" && !Array.isArray(values) ? values : {};
  const known = new Set(form.fields.map((f) => f.key));
  for (const key of Object.keys(input)) if (!known.has(key)) errors[key] = "This form has no such question.";
  const ids = {
    FLOCK: new Set(context.flocks.map((f) => f.id)),
    LAYER_FLOCK: new Set(context.flocks.filter((f) => f.layer).map((f) => f.id)),
    FEED: new Set(context.feeds.map((f) => f.id)),
    MEASURE: new Set(context.measures.map((m) => m.id)),
  };

  for (const field of form.fields) {
    const raw = input[field.key];
    const empty = raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "");
    const conditional = field.requiredWhen && clean[field.requiredWhen.key] === field.requiredWhen.equals;
    // A question that only applies to another answer (tank top-ups for a tank) is refused when that answer differs.
    // Until that answer is known the value is checked as usual and kept.
    if (field.onlyWhen && clean[field.onlyWhen.key] !== undefined && clean[field.onlyWhen.key] !== field.onlyWhen.equals) {
      if (!empty) errors[field.key] = "This question does not apply to that answer.";
      continue;
    }
    if (empty) {
      if (field.required || conditional) missing.push(field.key);
      else if (field.default !== undefined) clean[field.key] = field.default;
      continue;
    }
    switch (field.type) {
      case "FLOCK": case "FEED": case "MEASURE": {
        const set = ids[field.type === "FLOCK" && field.filter === "LAYER" ? "LAYER_FLOCK" : field.type];
        if (typeof raw !== "string" || !set.has(raw)) {
          errors[field.key] = field.filter === "LAYER" && ids.FLOCK.has(raw) ? "That flock is not a layer flock." : "That is not one of this farm's choices.";
        } else clean[field.key] = raw;
        break;
      }
      case "WATER_SOURCE": {
        // A new meter or tank name is allowed (the app accepts any name); the farm's existing names are offered first.
        const v = typeof raw === "string" ? raw.trim() : "";
        if (!v) { missing.push(field.key); break; }
        if (v.length > (field.max ?? 80)) { errors[field.key] = `Keep it to ${field.max ?? 80} characters.`; break; }
        const known = (context.waterSources ?? []).find((w) => w.source.toLowerCase() === v.toLowerCase());
        clean[field.key] = known ? known.source : v;
        break;
      }
      case "DATETIME": {
        const at = typeof raw === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(raw) ? new Date(raw) : null;
        const now = context.now ? new Date(context.now).getTime() : Date.now();
        if (!at || Number.isNaN(at.getTime())) errors[field.key] = "Give the time with its time zone (for example 2026-12-08T07:30-04:00).";
        else if (at.getTime() > now + 5 * 60000) errors[field.key] = "That time has not happened yet.";
        else clean[field.key] = at.toISOString();
        break;
      }
      case "DATE":
        if (!realCalendarDate(raw)) errors[field.key] = "Give the date as a real day (YYYY-MM-DD).";
        else if (raw > context.today) errors[field.key] = "That day has not happened yet.";
        else clean[field.key] = raw;
        break;
      case "INTEGER": {
        const n = typeof raw === "number" ? raw : typeof raw === "string" && /^\s*\d+\s*$/.test(raw) ? Number(raw) : NaN;
        if (!Number.isSafeInteger(n)) errors[field.key] = "Give a whole number.";
        else if (field.min !== undefined && n < field.min) errors[field.key] = `Give a number of ${field.min} or more.`;
        else clean[field.key] = n;
        break;
      }
      case "NUMBER": {
        const n = typeof raw === "number" ? raw : typeof raw === "string" && /^\s*\d+(\.\d+)?\s*$/.test(raw) ? Number(raw) : NaN;
        if (!Number.isFinite(n)) errors[field.key] = "Give a number.";
        else if (field.min !== undefined && (field.exclusiveMin ? n <= field.min : n < field.min)) errors[field.key] = "Give a number above zero.";
        else if (field.max !== undefined && n > field.max) errors[field.key] = "That number is too large. Check it.";
        else clean[field.key] = n;
        break;
      }
      case "CHOICE": {
        const v = typeof raw === "string" ? raw.trim().toUpperCase() : "";
        if (!field.choices.includes(v)) errors[field.key] = "Choose one of: " + field.choices.join(", ").toLowerCase() + ".";
        else clean[field.key] = v;
        break;
      }
      case "TEXT": {
        const v = typeof raw === "string" ? raw.trim() : "";
        if (!v) { if (field.required) missing.push(field.key); break; }
        if (field.max !== undefined && v.length > field.max) errors[field.key] = `Keep it to ${field.max} characters.`;
        else clean[field.key] = v;
        break;
      }
      default:
        errors[field.key] = "This question cannot be answered here.";
    }
  }
  // A conditional field answered before its condition was known is checked again now.
  for (const field of form.fields) {
    if (field.requiredWhen && clean[field.requiredWhen.key] === field.requiredWhen.equals
        && clean[field.key] === undefined && !errors[field.key] && !missing.includes(field.key)) missing.push(field.key);
  }
  return { values: clean, errors, missing, complete: !missing.length && !Object.keys(errors).length };
}

export const ACTOR_KINDS = ["OWNER", "MEMBER", "CREW"];
export const ACTOR_ROLES = ["OWNER", "MANAGER", "WORKER", "VIEWER"];
/** Roles that may record farm activity, as the app's record routes allow (currentUserOrRoleResponse default). */
export const RECORDING_ROLES = ["OWNER", "MANAGER", "WORKER"];
