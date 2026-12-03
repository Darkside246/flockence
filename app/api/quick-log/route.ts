import { NextResponse } from "next/server";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { ensureFarm, currentFarmId } from "@/lib/operations";
import { checkRateLimit } from "@/lib/rate-limit";
import { noteDate, parseFarmNote } from "@/lib/quick-log-rules.mjs";
import { quickLogAiEnabled, readNoteWithAi } from "@/lib/quick-log-ai";

/**
 * Quick log: turns a typed or spoken farm note into PROPOSED records. This route never writes a farm record. The
 * person checks each proposal and saves it through the same route as the manual form (mortality, egg collections,
 * feed usage, weights, expenses), so every validation, ledger rule, pen limit and role check still applies (§28).
 *
 * The rules reader always runs and costs nothing. The AI reader runs only when the server sets QUICK_LOG_AI=on, the
 * person asks for it, and the rules left part of the note unread; it is rate limited per person.
 */
/** Active flocks and feeds, for reading a note and for the Record activity forms. Farm-scoped by the session. */
async function farmContext() {
  const farmId = currentFarmId();
  const [batches, feeds] = await Promise.all([
    prisma.batch.findMany({ where: { farmId, status: "ACTIVE" }, select: { id: true, name: true, productionType: true, status: true, placementHouse: true }, orderBy: { name: "asc" } }),
    prisma.feedProduct.findMany({ where: { farmId, active: true }, select: { id: true, name: true, brand: true, defaultBagKg: true }, orderBy: { name: "asc" } }),
  ]);
  const flocks = batches.map((b) => ({ id: b.id, name: b.name, productionType: b.productionType, status: b.status, house: b.placementHouse }));
  const feedList = feeds.map((f) => ({ id: f.id, name: f.name, label: f.brand ? `${f.brand} ${f.name}` : f.name, bagKg: f.defaultBagKg == null ? null : Number(f.defaultBagKg) }));
  return { flocks, feedList };
}

/** The flocks, feeds and role the Record activity panel needs before anything is typed. Read-only. */
export async function GET(request: Request) {
  const session = await currentUserOrRoleResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const { flocks, feedList } = await farmContext();
  return NextResponse.json({
    flocks: flocks.map(({ id, name, productionType, house }) => ({ id, name, productionType, house })),
    feeds: feedList,
    aiAvailable: quickLogAiEnabled(),
    role: session.user.role,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const session = await currentUserOrRoleResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  let input: { text?: unknown; today?: unknown; useAi?: unknown };
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Send the note as JSON." }, { status: 400 }); }
  const text = typeof input.text === "string" ? input.text.trim().slice(0, 2000) : "";
  const today = typeof input.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.today) ? input.today : null;
  if (!text) return NextResponse.json({ error: "Type or say what happened on the farm." }, { status: 400 });
  if (!today) return NextResponse.json({ error: "The farm date is missing." }, { status: 400 });

  const { flocks, feedList } = await farmContext();

  const rules = parseFarmNote(text, { today, flocks, feeds: feedList });
  const aiAvailable = quickLogAiEnabled();
  let entries: object[] = rules.entries;
  let unparsed = rules.unparsed;
  let aiNote: string | null = null;

  if (aiAvailable && input.useAi === true && rules.unparsed.length) {
    const limit = await checkRateLimit("quick-log-ai:" + session.user.id, 30, 60 * 60_000);
    if (!limit.allowed) aiNote = `The AI reader is resting for ${Math.ceil(limit.retryAfterSeconds / 60)} minutes. The rules reading is shown.`;
    else {
      const ai = await readNoteWithAi(rules.unparsed.join(". "), { flocks, feeds: feedList.map(({ id, label }) => ({ id, name: label })) });
      if (ai.ok) {
        entries = [...rules.entries, ...ai.entries.map((e) => ({ ...e, date: noteDate(text, today) }))];
        unparsed = ai.unread;
      } else aiNote = ai.error;
    }
  }

  return NextResponse.json({
    entries,
    unparsed,
    notes: [...rules.notes, ...(aiNote ? [aiNote] : [])],
    aiAvailable,
    flocks: flocks.map(({ id, name, productionType, house }) => ({ id, name, productionType, house })),
    feeds: feedList,
    role: session.user.role,
  });
}
