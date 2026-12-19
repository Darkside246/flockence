import { WORKSPACES } from "./nav-config.mjs";

/**
 * "How do I…" help for farmers, shown on the Guide & help page (app/guide). Plain words, short steps, each with the page
 * where it is done. Pure data, so tests can check every link has a page. Keep the wording true to the screens.
 */
/** The menu's own name for the page a step or answer opens, so a button says where it goes. */
export function pageName(where) {
  const path = where.split("#")[0];
  for (const workspace of WORKSPACES) for (const entry of workspace.items) {
    const [label, href] = Array.isArray(entry) ? entry : entry.item;
    if (href === path) return label;
  }
  return "page";
}

export const HELP_GROUPS = Object.freeze(["Every day", "Flocks and houses", "Feed", "Fixing mistakes", "WhatsApp and team", "Understanding the numbers"]);

export const HELP_TOPICS = Object.freeze([
  {
    id: "daily-check", group: "Every day", where: "/operations",
    q: "How do I record today's deaths, feed and water?",
    steps: ["Open Daily round and pick the flock.", "Enter the birds that died today (and the reason, if you know it), the feed you put out and the water used.", "Save. If you did not count something, leave it blank: a blank is shown as missing, never as zero."],
  },
  {
    id: "weigh", group: "Every day", where: "/operations",
    q: "How do I weigh birds?",
    steps: ["Weigh once a week, on the same day and at the same time.", "Catch birds from different parts of the house, not only the ones near the door.", "Aim for 100 birds, or 1 in every 100 in a big house (Ross 2025 handbook).", "On the daily check, under Weight, enter the average weight and the number of birds weighed."],
  },
  {
    id: "leftover", group: "Every day", where: "/operations",
    q: "How do I record the feed left in the feeders?",
    steps: ["Before you fill the feeders, weigh what is left in them.", "On the daily check, enter it under Left in the feeders.", "Flockence then knows how much the birds really ate. It never assumes a waste figure."],
  },
  {
    id: "new-flock", group: "Flocks and houses", where: "/batches",
    q: "How do I start a new flock?",
    steps: ["Open Flocks and add a flock.", "Enter the number of chicks placed, the date placed and the house.", "Breed is optional: leave it blank if you are not sure."],
  },
  {
    id: "house", group: "Flocks and houses", where: "/housing",
    q: "How do I add a house or pen?",
    steps: ["Open Houses & pens and add the house.", "Enter the length and width, and count the drinkers, feeders and fans.", "Flockence uses the floor size to show how crowded the birds are and how much water they need in the heat."],
  },
  {
    id: "breed", group: "Flocks and houses", where: "/batches",
    q: "I don't know the breed. Does it matter?",
    steps: ["No. Flockence works without it.", "Forecasts then use the range of the known broiler lines, and get closer to your farm as your own flocks are recorded."],
  },
  {
    id: "bag-size", group: "Feed", where: "/settings#operations",
    q: "How do I record feed in bags or scoops?",
    steps: ["Open Settings, Farm operations (owners only). In the Feed catalogue, set the bag size of each feed (for example 25 kg).", "If you use a scoop, pan or bucket, weigh one full scoop once and enter its weight under Your feed measures.", "After that you can record feed in bags or scoops and Flockence turns it into kilograms."],
  },
  {
    id: "purchase", group: "Feed", where: "/finances",
    q: "How do I record a feed purchase?",
    steps: ["Open Finances and add the purchase when the feed arrives.", "Enter the feed, the bag size, the number of bags and the price per bag, and pick the supplier."],
  },
  {
    id: "stock-count", group: "Feed", where: "/movements#feed",
    q: "How do I count the feed in the store?",
    steps: ["Count the full bags and weigh any open bag.", "Open Movements, Feed counts, and record the count (owners and supervisors).", "Flockence shows the difference from the books; say why (spoiled, rats, miscount)."],
  },
  {
    id: "cancel", group: "Fixing mistakes", where: "/operations#records",
    q: "I entered something wrong. How do I fix it?",
    steps: ["On Daily round, open Flock records and find it under Recent records.", "An owner or supervisor chooses Cancel record and says why (for example \"entered against the wrong flock\").", "The cancelled record stays in the history with your reason. Then enter the right one."],
  },
  {
    id: "missed-day", group: "Fixing mistakes", where: "/operations",
    q: "I missed a day. What should I do?",
    steps: ["Record it as soon as you can, with the right date.", "If you really do not know, leave it: Flockence shows the day as missing and does not guess it."],
  },
  {
    id: "whatsapp", group: "WhatsApp and team", where: "/settings#farm",
    q: "How do I record from WhatsApp?",
    steps: ["Link your farm from your Oriya business. Once linked, Settings, Farm profile shows \"Connected to Oriya\".", "Send what happened in your own words. Oriya sends back a summary: check it and confirm before anything is saved.", "Send \"guide\" to see your set-up guide again."],
  },
  {
    id: "invite", group: "WhatsApp and team", where: "/team",
    q: "How do I add a worker?",
    steps: ["Open Team and invite the person by email (owners and supervisors).", "Give workers the Farm Hand role: they can record, but cannot change set-up or money."],
  },
  {
    id: "missing", group: "Understanding the numbers", where: "/guide",
    q: "Why does a figure say missing or not enough records?",
    steps: ["Flockence never fills a gap with zero or a guess, because that would make your figures look better or worse than they are.", "Record the missing days (or the missing count or weight) and the figure appears."],
  },
  {
    id: "forecast", group: "Understanding the numbers", where: "/guide",
    q: "How sure are the forecasts?",
    steps: ["Forecasts are shown as a range: the real figure should fall inside it about 8 times in 10.", "They start from published breed figures and learn from your own finished flocks, so they get closer as you keep recording."],
  },
]);
