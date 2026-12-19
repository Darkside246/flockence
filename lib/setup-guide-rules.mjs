// Farmer setup guide (owner, 8 December 2026): when a farm is set up, the farmer gets, by email and on WhatsApp, a
// step-by-step guide to what to record so Flockence works well for them, and how to do each step. Each step says why it
// matters in plain words. It also covers what Flockence will never assume: a bag or scoop weight, feed waste, the breed.
// The guide is ticked against the farm's own records, so a farmer who already did a step sees it done.
//
// Pure: no database, no network, no clock. lib/setup-guide.ts reads the farm's records; lib/mail.ts sends the email;
// Oriya fetches the WhatsApp text (app/api/integrations/oriya/setup-guide) and sends it from Operator Mode.

export const SETUP_GUIDE_VERSION = "setup-guide-1";

/**
 * The steps, in the order a new farm should do them. `optional` steps are never counted as missing.
 * `state` is the key in the farm state (lib/setup-guide.ts) that says whether the step is done: true, false, or null
 * (not known, shown as a step to do without a tick).
 */
export const SETUP_STEPS = Object.freeze([
  {
    id: "FLOCK", state: "hasFlock", where: "/batches",
    title: "Add your flock",
    why: "Every number Flockence works out (birds alive, feed per bird, growth) starts from the birds you placed and the day you placed them.",
    how: ["Open Flocks and add the flock.", "Enter the number of chicks placed, the date placed and the house they are in.", "Breed: enter it only if you know it. If it is not known, leave it blank: Flockence still works without it."],
  },
  {
    id: "HOUSE", state: "housesSetUp", where: "/housing",
    title: "Describe each house or pen",
    why: "The floor size and the drinkers and feeders decide how many birds fit, how much water they need in the heat, and whether they are crowded.",
    how: ["Open Houses & pens and add each house or pen.", "Measure the length and width in metres.", "Count the drinkers (nipples or bell drinkers), feeder pans and fans.", "Say whether the house is open-sided or closed."],
  },
  {
    id: "FEED_SIZES", state: "feedSizesKnown", where: "/settings#operations",
    title: "Tell Flockence your bag size and your scoop",
    why: "Flockence never guesses how much a bag or a scoop holds. Once you say it, you can record feed in bags or scoops and it is turned into kilograms for you.",
    how: ["Open Settings, Farm operations (owners only).", "Check your feeds are listed and set the bag size of each (for example 25 kg).", "If you feed with a scoop, pan or bucket, weigh one full scoop once and enter its weight."],
  },
  {
    id: "STOCK_COUNT", state: "stockCounted", where: "/movements#feed",
    title: "Count the feed in your store once",
    why: "Without a starting count, Flockence only knows the feed you bought through it. One count makes \"feed on hand\" and \"days of feed left\" true for your farm.",
    how: ["Count the bags in the store (and weigh any open bag).", "Open Movements, Feed counts, and record the count (owners and supervisors).", "Count again now and then: Flockence shows the difference from the books, and you say why (spoiled, rats, miscount)."],
  },
  {
    id: "PURCHASES", state: "purchasesRecorded", where: "/finances",
    title: "Record every feed purchase with its price",
    why: "Purchases keep the feed in store up to date and give the real cost of feed per bird and per kilogram of meat.",
    how: ["Each time feed arrives, record the feed, bag size, number of bags and price per bag.", "Pick the supplier so prices can be compared later."],
  },
  {
    id: "DAILY", state: "dailyRecent", where: "/operations",
    title: "Do the daily check every day",
    why: "Deaths, feed put out and water each day are what everything else is built on. A missed day is shown as missing, never as zero.",
    how: ["Once a day, open the daily check for each flock.", "Enter the birds that died or were culled that day, the feed put out, and the water used.", "You can also send it on WhatsApp, for example \"House 1: 3 dead, 4 bags feed\"."],
  },
  {
    id: "LEFTOVER", state: "leftoverWeighed", where: "/operations",
    title: "Weigh what is left in the feeders, and what is spilt",
    why: "Feed put out is not feed eaten. Weighing the leftover tells you how much the birds really ate and how much is wasted. Flockence never assumes a waste figure: it uses only what you weigh.",
    how: ["At least once a week, before filling the feeders, weigh what is left in them.", "Weigh spilt or wet feed you throw away.", "Enter both on the daily check."],
  },
  {
    id: "WATER", state: "waterRecent", where: "/operations",
    title: "Read the water meter or tank every day",
    why: "Water is the first sign of trouble: birds drink less before they eat less. In the heat they need much more. Readings also show leaks.",
    how: ["Read the meter (or the tank level) at the same time each day and enter it.", "If you refill a tank, enter how much went in.", "Enter water used for cleaning or flushing lines, so it is not counted as drunk."],
  },
  {
    id: "WEIGH", state: "weighedRecently", where: "/operations",
    title: "Weigh a sample of birds every week",
    why: "Weights show whether the flock is on track, when it will reach market weight, and the feed conversion. One average can hide a split flock, so weigh enough birds.",
    how: ["Once a week, weigh at least 100 birds or 1 in every 100 in the house, whichever is more (Ross Broiler Management Handbook 2025).", "Catch birds from several places in the house, not just near the door.", "Enter the number weighed and the average weight."],
  },
  {
    id: "TEMPERATURE", state: "temperatureRecent", where: "/devices",
    title: "Keep a thermometer in each house",
    why: "Heat is the biggest risk to birds in our climate. The house temperature tells Flockence how much extra water the birds need and when to warn you.",
    how: ["Hang a thermometer (or a connected sensor) at bird height, out of direct sun.", "Enter the temperature on the daily check, or connect the sensor under Devices."],
  },
  {
    id: "WHATSAPP", state: "whatsappLinked", where: "/settings#farm", optional: true,
    title: "Record from WhatsApp",
    why: "You can send your records from the pen as a WhatsApp message. Oriya turns it into the right records and asks you to confirm before anything is saved.",
    how: ["Link your farm from your Oriya business. Once linked, Settings, Farm profile shows \"Connected to Oriya\".", "Send what happened in your own words. Check the summary Oriya sends back and confirm it."],
  },
  {
    id: "TEAM", state: "teamInvited", where: "/team", optional: true,
    title: "Invite the people who do the work",
    why: "When each person records under their own name, you can see who recorded what, and records can be checked later.",
    how: ["Open Team and invite each worker or supervisor by email.", "Give workers the Farm Hand role: they can record, but cannot change set-up or money."],
  },
]);

/** What Flockence needs from a finished flock before it learns from it (docs/projection-engine/DESIGN.md §5.2). */
export const LEARNING_NOTE = "After each flock, Flockence compares what happened with what it expected, and learns how your farm performs. A flock counts when its deaths, feed on most days, weekly weights and the final birds out are all recorded.";

/** state: { [key]: true | false | null }. Returns the steps with `done`, counts, and the next three steps to do. */
/**
 * The guide for one farm. `hidden` leaves out steps the farm cannot do on this server (for example feed counts while
 * movements are switched off), so they are neither shown nor counted.
 */
export function buildSetupGuide(state = {}, { hidden = [] } = {}) {
  const steps = SETUP_STEPS.filter((s) => !hidden.includes(s.id)).map((s) => {
    const v = state[s.state];
    return { id: s.id, title: s.title, why: s.why, how: [...s.how], where: s.where, optional: Boolean(s.optional), done: v === true ? true : v === false ? false : null };
  });
  const required = steps.filter((s) => !s.optional);
  const doneCount = required.filter((s) => s.done === true).length;
  // Next: required steps not done first, then those that wait for a flock (null), then optional ones.
  const rank = (s) => (s.optional ? 2 : s.done === false ? 0 : 1);
  const next = steps.filter((s) => s.done !== true).sort((a, b) => rank(a) - rank(b)).slice(0, 3).map((s) => s.id);
  return { version: SETUP_GUIDE_VERSION, steps, doneCount, total: required.length, next };
}

const link = (appUrl, path) => {
  try { return new URL(path, appUrl).href; } catch { return null; }
};

/** WhatsApp text: short, *bold* the WhatsApp way, done steps ticked, the next steps first with how to do them. */
export function setupGuideWhatsAppText(guide, farmName, appUrl = null) {
  const name = String(farmName || "your farm").slice(0, 80);
  const byId = new Map(guide.steps.map((s) => [s.id, s]));
  const lines = [`*Getting the most out of Flockence: ${name}*`, `${guide.doneCount} of ${guide.total} set-up steps done.`, ""];
  if (guide.next.length) {
    lines.push("*Do these next:*");
    guide.next.forEach((id, i) => {
      const s = byId.get(id);
      lines.push(`${i + 1}. *${s.title}*${s.optional ? " (optional)" : ""}`, `   Why: ${s.why}`, ...s.how.map((h) => `   - ${h}`));
      const url = appUrl ? link(appUrl, s.where) : null;
      if (url) lines.push(`   ${url}`);
      lines.push("");
    });
  } else {
    lines.push("Every set-up step is done. Keep up the daily check and the weekly weighing.", "");
  }
  lines.push("*All steps:*", ...guide.steps.map((s) => `${s.done === true ? "✅" : "⬜"} ${s.title}${s.optional ? " (optional)" : ""}`), "");
  const page = appUrl ? link(appUrl, "/guide") : null;
  lines.push(LEARNING_NOTE, "", "Reply \"guide\" any time to see this again." + (page ? ` Help and the full guide: ${page}` : ""));
  return lines.join("\n");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** The email: every step with why and how, the done ones ticked, links into the farm's own Flockence. */
export function setupGuideEmail(guide, farmName, appUrl = null) {
  const name = String(farmName || "your farm").slice(0, 80);
  const subject = "Getting the most out of Flockence";
  const intro = `Here is how to set up ${name} so that Flockence works well for you. Do the steps in order; each one says why it matters and how to do it. Steps you have already done are ticked. ${guide.doneCount} of ${guide.total} are done.`;
  const text = [intro, ""];
  const html = [`<p>${escapeHtml(intro)}</p>`];
  guide.steps.forEach((s, i) => {
    const url = appUrl ? link(appUrl, s.where) : null;
    const mark = s.done === true ? "Done" : "To do";
    text.push(`${i + 1}. ${s.title}${s.optional ? " (optional)" : ""} [${mark}]`, `Why: ${s.why}`, ...s.how.map((h) => `- ${h}`), ...(url ? [url] : []), "");
    html.push(
      `<h3 style="margin:18px 0 4px">${i + 1}. ${escapeHtml(s.title)}${s.optional ? " (optional)" : ""} <span style="font-weight:normal;color:${s.done === true ? "#2e7d32" : "#8a6d00"}">${mark}</span></h3>`,
      `<p style="margin:0 0 4px"><strong>Why:</strong> ${escapeHtml(s.why)}</p>`,
      `<ul style="margin:0 0 4px">${s.how.map((h) => `<li>${escapeHtml(h)}</li>`).join("")}</ul>`,
      url ? `<p style="margin:0"><a href="${escapeHtml(url)}">Open in Flockence</a></p>` : "",
    );
  });
  const page = appUrl ? link(appUrl, "/guide") : null;
  text.push(LEARNING_NOTE, ...(page ? ["", `Your guide, ticked as you go, and help with every step: ${page}`] : []));
  html.push(`<p>${escapeHtml(LEARNING_NOTE)}</p>`, page ? `<p><a href="${escapeHtml(page)}">Open Guide &amp; help in Flockence</a>: your guide, ticked as you go, and help with every step.</p>` : "");
  return { subject, text: text.join("\n"), html: html.join("") };
}
