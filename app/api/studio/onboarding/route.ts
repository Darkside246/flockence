import { addPartnerDomain, decidePartnerAccount, invitePartnerAccount, listOnboarding, removePartnerDomain, verifyPartnerDomain } from "@/lib/partner-accounts";
import { studioAccess, studioJson } from "@/lib/studio";

export const runtime = "nodejs";

/** Partner accounts and work domains, for Flockence data stewards. */
export async function GET(request: Request) {
  const access = await studioAccess(request, false, { stewardOnly: true });
  if (access.response) return access.response;
  return studioJson(await listOnboarding());
}

export async function POST(request: Request) {
  const access = await studioAccess(request, true, { stewardOnly: true });
  if (access.response) return access.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const actor = access.user.name || access.user.email || access.user.id;
  const id = typeof body?.id === "string" ? body.id : "";
  let result: Record<string, unknown>;
  switch (body?.op) {
    case "invite": result = await invitePartnerAccount(actor, body); break;
    case "decide": result = await decidePartnerAccount(actor, id, body); break;
    case "domain-add": result = await addPartnerDomain(actor, body); break;
    case "domain-verify": result = await verifyPartnerDomain(actor, id); break;
    case "domain-remove": result = await removePartnerDomain(actor, id); break;
    default: return studioJson({ error: "Unknown action." }, 400);
  }
  if (typeof result.error === "string") return studioJson({ error: result.error }, 400);
  return studioJson(result);
}
