import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/farm-scope";
import { agridataEnabled } from "@/lib/agridata";
import { buildSetupGuide, setupGuideEmail, type SetupGuide, type SetupState } from "@/lib/setup-guide-rules.mjs";

/**
 * The farmer setup guide, ticked against this farm's own records (lib/setup-guide-rules.mjs has the steps and wording).
 * Runs inside the farm scope (runAsFarm or a signed-in session), so every read is limited to the current farm.
 */

const DAY = 86_400_000;
/** Setting key that records the one automatic guide email, so it is sent once per farm. */
export const GUIDE_EMAILED_KEY = "setup_guide.emailed_at";

/** Whether each step is done, from the records. Reads only counts and flags, never record contents. */
export async function loadSetupState(now = new Date()): Promise<SetupState> {
  const farmId = currentFarmId();
  const since = (days: number) => new Date(now.getTime() - days * DAY);
  const [
    flocks, penRows, feedSized, measures, stockCounts, purchases, dailyChecks, leftovers, water, weights,
    thermometer, checkTemps, link, users,
  ] = await Promise.all([
    prisma.batch.count({ where: { farmId } }),
    prisma.setting.findMany({ where: { farmId, key: { startsWith: "PENCFG::" } }, select: { value: true }, take: 50 }),
    prisma.feedProduct.count({ where: { farmId, active: true, defaultBagKg: { not: null } } }),
    prisma.feedMeasure.count({ where: { farmId, active: true, kgPerUnit: { not: null } } }),
    prisma.feedStockCount.count({ where: { farmId } }),
    prisma.feedPurchase.count({ where: { farmId } }),
    prisma.dailyFlockCheck.count({ where: { farmId, date: { gte: since(3) } } }),
    prisma.feedUsage.count({ where: { batch: { farmId }, leftoverKg: { not: null }, date: { gte: since(14) } } }),
    prisma.waterReading.count({ where: { farmId, readAt: { gte: since(7) } } }),
    prisma.weightRecord.count({ where: { batch: { farmId }, liveOrDressed: "LIVE", date: { gte: since(8) } } }),
    prisma.thermometerReading.count({ where: { farmId, readAt: { gte: since(2) } } }),
    prisma.dailyFlockCheck.count({ where: { farmId, date: { gte: since(3) }, temperatureC: { not: null } } }),
    prisma.setting.count({ where: { farmId, key: "ORIYA_LINK" } }),
    prisma.user.count({ where: { farmId } }),
  ]);
  const activeFlocks = await prisma.batch.count({ where: { farmId, status: "ACTIVE" } });
  // A house counts as described when it has a floor size and at least one drinker.
  const housesSetUp = penRows.some(({ value }) => {
    try {
      const p = JSON.parse(value) as { lengthM?: number; widthM?: number; nipples?: number; bellDrinkers?: number; active?: boolean };
      return p.active !== false && Number(p.lengthM) > 0 && Number(p.widthM) > 0 && (Number(p.nipples) > 0 || Number(p.bellDrinkers) > 0);
    } catch { return false; }
  });
  // Daily steps can only be done while a flock is on the farm; with none, they are shown without a tick (null).
  const daily = (count: number) => (activeFlocks > 0 ? count > 0 : null);
  return {
    hasFlock: flocks > 0,
    housesSetUp,
    feedSizesKnown: feedSized > 0 || measures > 0,
    stockCounted: stockCounts > 0,
    purchasesRecorded: purchases > 0,
    dailyRecent: daily(dailyChecks),
    leftoverWeighed: daily(leftovers),
    waterRecent: daily(water),
    weighedRecently: daily(weights),
    temperatureRecent: thermometer > 0 || checkTemps > 0 ? true : daily(0),
    whatsappLinked: link > 0,
    teamInvited: users > 1,
  };
}

export async function farmSetupGuide(now = new Date()): Promise<{ guide: SetupGuide; farmName: string }> {
  const [state, farm] = await Promise.all([
    loadSetupState(now),
    prisma.farm.findUnique({ where: { id: currentFarmId() }, select: { name: true } }),
  ]);
  // Feed counts live on Movements, which needs the server's AgriData switch; without it the step cannot be done.
  const hidden = agridataEnabled() ? [] : (["STOCK_COUNT"] as const);
  return { guide: buildSetupGuide(state, { hidden }), farmName: farm?.name ?? "your farm" };
}

/** The farm's public address for links in the guide, or null when APP_URL is not a plain https address. */
export function guideAppUrl(): string | null {
  try {
    const base = new URL(process.env.APP_URL ?? "");
    return base.protocol === "https:" && !base.username && !base.password ? base.origin : null;
  } catch {
    return null;
  }
}

/** Addresses that can receive email: Oriya sign-ins keep a placeholder ending @oriya.invalid, which is never mailed. */
export function mailableAddress(email: string | null | undefined): email is string {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !email.toLowerCase().endsWith(".invalid");
}

/**
 * Email the guide to the farm's owners once (automatic sends at sign-up or when WhatsApp is connected). Returns how many
 * were sent. Off when FLOCKENCE_SETUP_GUIDE_EMAIL=off. The marker is written first, so two triggers at once send once.
 */
export async function emailSetupGuideOnce(now = new Date()): Promise<number> {
  if (process.env.FLOCKENCE_SETUP_GUIDE_EMAIL === "off") return 0;
  const farmId = currentFarmId();
  try {
    await prisma.setting.create({ data: { farmId, key: GUIDE_EMAILED_KEY, value: now.toISOString() } });
  } catch {
    return 0; // already sent (unique farmId + key)
  }
  const owners = await prisma.user.findMany({ where: { farmId, role: "OWNER" }, select: { id: true, email: true } });
  const to = owners.filter((o) => mailableAddress(o.email));
  if (!to.length) {
    // Nobody to email yet (for example a farm set up through Oriya): let a later trigger try again.
    await prisma.setting.deleteMany({ where: { farmId, key: GUIDE_EMAILED_KEY } });
    return 0;
  }
  const { sendSetupGuideEmail } = await import("@/lib/mail");
  const { guide, farmName } = await farmSetupGuide(now);
  const message = setupGuideEmail(guide, farmName, guideAppUrl());
  let sent = 0;
  for (const owner of to) if (await sendSetupGuideEmail(owner.email, message, `flockence-setup-guide-${farmId}-${owner.id}`)) sent++;
  // Not accepted (for example email not set up on the server): let a later trigger try again.
  if (sent === 0) await prisma.setting.deleteMany({ where: { farmId, key: GUIDE_EMAILED_KEY } });
  return sent;
}
