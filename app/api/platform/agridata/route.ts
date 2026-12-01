import { NextResponse } from "next/server";
import { z } from "zod";
import { platformAdministrator } from "@/lib/platform-access";
import { isTrustedAppOrigin } from "@/lib/request-origin";
import { agridataEnabled } from "@/lib/agridata";
import { SharingError, adminOverview, createPartner, createProgramme, previewProgramme, setProgrammeStatus } from "@/lib/data-sharing";

const headers = { "Cache-Control": "private, no-store" };
const fail = (error: unknown) => error instanceof SharingError
  ? NextResponse.json({ error: error.message }, { status: error.status, headers })
  : NextResponse.json({ error: "That could not be saved." }, { status: 503, headers });

async function guard(request: Request, write: boolean) {
  if (!agridataEnabled()) return { admin: null, response: NextResponse.json({ error: "AgriData is not switched on." }, { status: 404, headers }) };
  const admin = await platformAdministrator(request);
  if (!admin) return { admin: null, response: NextResponse.json({ error: "Platform administrators only." }, { status: 403, headers }) };
  if (write && !isTrustedAppOrigin(request)) return { admin: null, response: NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers }) };
  return { admin, response: null };
}

/** Partners and programmes, or ?preview=<programme id>&scope=CONSENTED|ALL_FARMS_INTERNAL for what it would publish. */
export async function GET(request: Request) {
  const { admin, response } = await guard(request, false);
  if (response) return response;
  const url = new URL(request.url);
  const preview = url.searchParams.get("preview");
  try {
    if (preview) {
      const scope = url.searchParams.get("scope") === "ALL_FARMS_INTERNAL" ? "ALL_FARMS_INTERNAL" : "CONSENTED";
      return NextResponse.json(await previewProgramme(preview, scope, admin.email), { headers });
    }
    return NextResponse.json(await adminOverview(), { headers });
  } catch (error) { return fail(error); }
}

const partner = z.object({ type: z.literal("partner"), name: z.string().max(160), kind: z.string().max(20), contact: z.string().max(200).nullish(), agreementRef: z.string().max(120).nullish() });
const programme = z.object({
  type: z.literal("programme"), code: z.string().max(40), name: z.string().max(160), partnerOrganisationId: z.string().max(128), purpose: z.string().max(2000),
  datasets: z.array(z.string().max(40)).max(10), policyVersion: z.string().max(40), policyText: z.string().max(20000),
  minFarms: z.number().int().optional(), dominanceShare: z.number().optional(), publicationDelayDays: z.number().int().optional(),
});

/** Add a partner organisation (DRAFT) or a programme (DRAFT). */
export async function POST(request: Request) {
  const { response } = await guard(request, true);
  if (response) return response;
  const body = await request.json().catch(() => null);
  try {
    const p = partner.safeParse(body);
    if (p.success) return NextResponse.json(await createPartner(p.data), { status: 201, headers });
    const g = programme.safeParse(body);
    if (g.success) return NextResponse.json(await createProgramme(g.data), { status: 201, headers });
    return NextResponse.json({ error: "Send a partner or a programme." }, { status: 400, headers });
  } catch (error) { return fail(error); }
}

/** Change a programme's status. Opening one needs the legal gate (AGRIDATA_EXTERNAL_SHARING=on) and a signed partner. */
export async function PATCH(request: Request) {
  const { response } = await guard(request, true);
  if (response) return response;
  const input = z.object({ id: z.string().max(128), status: z.enum(["DRAFT", "ACTIVE", "CLOSED"]) }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose the programme and status." }, { status: 400, headers });
  try { return NextResponse.json(await setProgrammeStatus(input.data.id, input.data.status), { headers }); } catch (error) { return fail(error); }
}
