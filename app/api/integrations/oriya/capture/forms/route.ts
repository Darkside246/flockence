import { z } from "zod";
import { formsForFarm } from "@/lib/capture-forms.mjs";
import { actorMayRecord, actorSchema, captureContext, captureRespond, requestIdSchema, signedCapture } from "@/lib/oriya-capture";

export const runtime = "nodejs";

/**
 * The form definitions Oriya's Operator Mode asks from, with this farm's own flocks, feeds and measures as choices
 * (docs/whatsapp-capture/HANDOVER_PROMPT.md section 5). Read-only. Signed with the farm's Oriya link, used once.
 */
const schema = z.strictObject({
  purpose: z.literal("flockence.capture.forms.v1"),
  farmId: z.string(),
  requestId: requestIdSchema,
  actor: actorSchema,
});

export async function POST(request: Request) {
  return signedCapture(request, schema, "forms", 30, 2048, async ({ body }) => {
    if (!actorMayRecord(body.actor)) return captureRespond({ error: "ROLE_CANNOT_RECORD" }, 403);
    const context = await captureContext();
    return captureRespond({ version: 1, today: context.today, forms: formsForFarm(context) });
  });
}
