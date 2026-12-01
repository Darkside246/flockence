import { NextResponse } from "next/server";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { ensureFarm } from "@/lib/operations";
import { checkRateLimit } from "@/lib/rate-limit";
import { farmPerformance, rebuildAnalysisArea } from "@/lib/analytics";

const headers = { "Cache-Control": "private, no-store" };

/** Farm Performance Intelligence from this farm's own records. ?rebuild=1 rebuilds the analysis area first. */
export async function GET(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  await ensureFarm();
  if (new URL(request.url).searchParams.get("rebuild") === "1") {
    const limit = await checkRateLimit("analysis-rebuild:" + access.user.farmId, 6, 15 * 60_000);
    if (!limit.allowed) return NextResponse.json({ error: "Rebuilt recently. Try again in a few minutes." }, { status: 429, headers });
    await rebuildAnalysisArea(true);
  }
  return NextResponse.json(await farmPerformance(), { headers });
}
