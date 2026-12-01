import { studioAccess, studioJson } from "@/lib/studio";
import { addPartnerMember, listPartnerAccess, revokePartnerMember } from "@/lib/official-stats";

export const runtime = "nodejs";

/** Partner sign-in: who may use the Studio for which partner organisation. Stewards only. */
export async function GET(request: Request) {
  const access = await studioAccess(request, false, { stewardOnly: true });
  if (access.response) return access.response;
  return studioJson({ partners: await listPartnerAccess() });
}

export async function POST(request: Request) {
  const access = await studioAccess(request, true, { stewardOnly: true });
  if (access.response) return access.response;
  const result = await addPartnerMember(access.user.name || access.user.id, (await request.json().catch(() => ({}))) ?? {});
  if ("error" in result && result.error) return studioJson(result, 400);
  return studioJson(result);
}

export async function DELETE(request: Request) {
  const access = await studioAccess(request, true, { stewardOnly: true });
  if (access.response) return access.response;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return studioJson({ error: "Unknown membership." }, 400);
  return studioJson(await revokePartnerMember(access.user.name || access.user.id, id));
}
