import { z } from "zod";
import { callVisionModel, visionConfigured } from "@/lib/vision-provider";

/**
 * Optional AI reading of a farm note, for notes the rules parser could not read. Off unless the server sets
 * QUICK_LOG_AI=on (a paid model call per note, so the owner switches it on; directive §27). It reuses the model
 * provider Farm Vision is already configured with; no new service or key.
 *
 * The model only proposes. Its answer is checked against a strict schema, flocks must be one of this farm's, and the
 * result is shown to the person exactly like a rules proposal, then saved through the normal routes (directive §28).
 */
export function quickLogAiEnabled() {
  return process.env.QUICK_LOG_AI === "on" && visionConfigured();
}

const count = z.number().int().min(0).max(1_000_000);
const entry = z.discriminatedUnion("type", [
  z.object({ type: z.literal("MORTALITY"), flockId: z.string().nullable(), kind: z.enum(["DIED", "CULLED", "MISSING"]), quantity: count.min(1), reason: z.string().max(120).nullable() }),
  z.object({ type: z.literal("EGGS"), flockId: z.string().nullable(), totalEggs: count.nullable(), brokenEggs: count, crackedEggs: count, dirtyEggs: count, floorEggs: count, rejectedEggs: count }),
  z.object({ type: z.literal("FEED"), flockId: z.string().nullable(), amount: z.number().positive().max(100_000), unit: z.enum(["KG", "G", "LB", "BAG"]), feedProductId: z.string().nullable() }),
  z.object({ type: z.literal("WEIGHT"), flockId: z.string().nullable(), avgWeightKg: z.number().positive().max(20), quantity: count.min(1).nullable() }),
  z.object({ type: z.literal("EXPENSE"), amount: z.number().positive().max(10_000_000), description: z.string().min(2).max(120), category: z.string().min(2).max(40) }),
]);
const reply = z.object({ entries: z.array(entry).max(12), unread: z.array(z.string().max(300)).max(12) });

const INSTRUCTIONS = `You read short notes written or spoken by poultry farm workers and turn them into proposed farm records.
Return only JSON: {"entries":[...],"unread":[...]}.
Entry types: MORTALITY {flockId, kind: DIED|CULLED|MISSING, quantity, reason|null}; EGGS {flockId, totalEggs|null, brokenEggs, crackedEggs, dirtyEggs, floorEggs, rejectedEggs};
FEED (feed put out, never a purchase) {flockId, amount, unit: KG|G|LB|BAG, feedProductId|null}; WEIGHT {flockId, avgWeightKg, quantity|null}; EXPENSE {amount, description, category}.
Use only numbers the note states. Never estimate, never fill in a number that is not in the note: use null.
flockId and feedProductId must be one of the ids given, or null if the note does not say which. Put anything you cannot map in "unread".`;

export async function readNoteWithAi(note: string, ctx: { flocks: { id: string; name: string; productionType: string | null }[]; feeds: { id: string; name: string }[] }) {
  const prompt = JSON.stringify({ note: note.slice(0, 2000), flocks: ctx.flocks.map(({ id, name, productionType }) => ({ id, name, productionType })), feeds: ctx.feeds });
  const answer = await callVisionModel({ instructions: INSTRUCTIONS, prompt, images: [] });
  if (!answer.ok) return { ok: false as const, error: "The AI reader is not available right now. The rules reading is shown instead." };
  const json = answer.text.slice(answer.text.indexOf("{"), answer.text.lastIndexOf("}") + 1);
  let parsed: z.infer<typeof reply>;
  try { parsed = reply.parse(JSON.parse(json)); } catch { return { ok: false as const, error: "The AI reader gave an answer Flockence could not check, so it was not used." }; }
  const flockIds = new Set(ctx.flocks.map((f) => f.id));
  const feedIds = new Set(ctx.feeds.map((f) => f.id));
  const entries = parsed.entries.map((e) => {
    const flockId = "flockId" in e && e.flockId && flockIds.has(e.flockId) ? e.flockId : null;
    const fields = { ...e, ...("flockId" in e ? { flockId } : {}), ...(e.type === "FEED" ? { feedProductId: e.feedProductId && feedIds.has(e.feedProductId) ? e.feedProductId : null } : {}) };
    const missing: string[] = [];
    if (e.type !== "EXPENSE" && !flockId) missing.push("flock");
    if (e.type === "EGGS" && e.totalEggs == null) missing.push("total eggs collected");
    if (e.type === "WEIGHT" && e.quantity == null) missing.push("birds weighed");
    return { ...fields, status: "PROPOSED" as const, source: "ai" as const, text: note.slice(0, 300), missing };
  });
  return { ok: true as const, entries, unread: parsed.unread, usage: answer.usage };
}
