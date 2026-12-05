import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { ensureFarm } from "@/lib/operations";
import { calendarDateInTimeZone } from "@/lib/poultry-metrics.mjs";
import { periodRange } from "@/lib/finance-overview.mjs";
import { financeOverview } from "@/lib/finance-overview-data";

/** Directive §46 financial overview for a period (this-month, last-month, last-30-days, this-year). Read-only. */
export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const today = calendarDateInTimeZone(new Date()) ?? new Date().toISOString().slice(0, 10);
  const period = new URL(request.url).searchParams.get("period") || "this-month";
  const range = periodRange(period, today);
  if (!range) return NextResponse.json({ error: "Choose this-month, last-month, last-30-days or this-year." }, { status: 400 });
  return NextResponse.json({ period, ...(await financeOverview(range.from, range.to)) }, { headers: { "Cache-Control": "private, no-store" } });
}
