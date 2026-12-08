// Published form definitions for WhatsApp capture through Oriya's Operator Mode (docs/whatsapp-capture/HANDOVER_PROMPT.md).
// One set of rules: Oriya asks the questions these definitions describe; Flockence checks and saves. Each field is
// REQUIRED (the farmer must say it), OPTIONAL (may be skipped), LOOKUP (picked from this farm's own records) or, in
// `derived`, worked out by Flockence and never typed. Field rules mirror the app route named in `route`.

export const LOSS_KINDS = ["DIED", "CULLED", "MISSING"];
export const DISPOSAL_METHODS = ["BURIED", "BURNED", "COMPOSTED", "RENDERED", "COLLECTED"];
export const FEED_UNITS = ["BAG", "KG", "G", "LB", "MEASURE"];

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
]);

export function captureForm(id, version) {
  return CAPTURE_FORMS.find((form) => form.id === id && (version === undefined || form.version === version)) ?? null;
}

/** The definitions with this farm's own choices filled in. Never an internal record shown without a friendly name. */
export function formsForFarm(context) {
  const pick = (type) => {
    if (type === "FLOCK") return context.flocks.map((f) => ({ value: f.id, label: f.label }));
    if (type === "FEED") return context.feeds.map((f) => ({ value: f.id, label: f.label }));
    if (type === "MEASURE") return context.measures.map((m) => ({ value: m.id, label: m.label }));
    return undefined;
  };
  return CAPTURE_FORMS.map((form) => ({
    ...form,
    fields: form.fields.map((field) => {
      const options = pick(field.type);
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
 * Context: { flocks, feeds, measures: [{ id }], today: "YYYY-MM-DD" in the farm's time zone }.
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
    FEED: new Set(context.feeds.map((f) => f.id)),
    MEASURE: new Set(context.measures.map((m) => m.id)),
  };

  for (const field of form.fields) {
    const raw = input[field.key];
    const empty = raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "");
    const conditional = field.requiredWhen && clean[field.requiredWhen.key] === field.requiredWhen.equals;
    if (empty) {
      if (field.required || conditional) missing.push(field.key);
      else if (field.default !== undefined) clean[field.key] = field.default;
      continue;
    }
    switch (field.type) {
      case "FLOCK": case "FEED": case "MEASURE":
        if (typeof raw !== "string" || !ids[field.type].has(raw)) errors[field.key] = "That is not one of this farm's choices.";
        else clean[field.key] = raw;
        break;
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
