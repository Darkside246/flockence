import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authError, requireCurrentUser } from "@/lib/current-user";
import { oriyaBaseUrl } from "@/lib/oriya-farm-link";
import { farmLinkId } from "@/lib/oriya-account.mjs";
export async function GET(request: Request) {
  const headers = {"Cache-Control": "private, no-store"};
  try {
    const user = await requireCurrentUser(request);
    const row = await prisma.setting.findUnique({where: {farmId_key: {farmId: user.farmId, key: "ORIYA_BUSINESS_ID"}}, select: {value: true}});
    const base = oriyaBaseUrl();
    if (!row || !base) return NextResponse.json({connected: false}, {headers});
    const code = farmLinkId(row.value);
    const url = new URL("/agriculture/poultry", base);
    url.searchParams.set("farm_link", code);
    return NextResponse.json({connected: true, farmLinkId: code, oriyaUrl: url.toString()}, {headers});
  } catch (error) { return authError(error) ?? NextResponse.json({error: "Connection could not be loaded."}, {status: 503, headers}); }
}
