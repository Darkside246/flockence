import { NextResponse } from "next/server";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { ensureFarm } from "@/lib/operations";
import { dataQuality } from "@/lib/farm-data";

/** How complete and consistent this farm's own records are. Owners and supervisors. Nothing is shared. */
export async function GET(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  await ensureFarm();
  return NextResponse.json(await dataQuality(), { headers: { "Cache-Control": "private, no-store" } });
}
