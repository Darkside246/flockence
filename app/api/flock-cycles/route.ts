import { NextResponse } from "next/server";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { ensureFarm } from "@/lib/operations";
import { farmCycles } from "@/lib/flock-cycle";

/** Flock cycles: placement to slaughter, cash and full cost per kg, early warnings and past-flock comparison. */
export async function GET(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  await ensureFarm();
  return NextResponse.json(await farmCycles(), { headers: { "Cache-Control": "private, no-store" } });
}
