import { NextResponse } from "next/server";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { ensureFarm } from "@/lib/operations";
import { climateHistory } from "@/lib/climate-history";

const headers = { "Cache-Control": "private, no-store" };

/** Climate over time from this farm's own thermometers: months side by side across years, and nights against the day after. */
export async function GET(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  await ensureFarm();
  try {
    return NextResponse.json(await climateHistory(), { headers });
  } catch (error) {
    console.error("[climate-history] Not built", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Climate history could not be worked out just now. Try again later." }, { status: 503, headers });
  }
}
