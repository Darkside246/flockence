import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { DATASETS, LEVELS, METRICS } from "@/lib/catalogue.mjs";

/** The data catalogue and metric registry: what each dataset's records are and how each figure is calculated. */
export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  return NextResponse.json({ levels: LEVELS, datasets: DATASETS, metrics: METRICS }, { headers: { "Cache-Control": "private, max-age=300" } });
}
