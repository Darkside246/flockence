import { NextResponse } from "next/server";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { ensureFarm } from "@/lib/operations";
import { censusSummary } from "@/lib/farm-data";

/** A census-ready summary of this farm from its own records, to show the census enumerator. Nothing is shared. */
export async function GET(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  await ensureFarm();
  return NextResponse.json(await censusSummary(), { headers: { "Cache-Control": "private, no-store" } });
}
