import { NextResponse } from "next/server";
import { z } from "zod";
import { SETTINGS_ROLES } from "@/lib/farm-roles";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { isTrustedAppOrigin } from "@/lib/request-origin";
import { checkRateLimit } from "@/lib/rate-limit";
import { SensorAccountError, chooseSensors, connectSensorAccount, disconnectSensorAccount, pollSensorAccounts, sensorAccountsStatus } from "@/lib/sensor-accounts";

const headers = { "Cache-Control": "private, no-store" };
const provider = z.enum(["GOVEE", "SENSORPUSH"]);

async function guard(request: Request, write: boolean) {
  const access = await currentUserOrRoleResponse(request, SETTINGS_ROLES);
  if (access.response) return access.response;
  if (write && !isTrustedAppOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers });
  if (write) {
    const limit = await checkRateLimit("sensor-accounts:" + access.user.farmId, 20, 15 * 60_000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many changes at once. Try again shortly." }, { status: 429, headers });
  }
  return null;
}

/**
 * The farm's sensor accounts and the latest reading of each sensor. Opening Settings does not read the sensors: they
 * are read on the 10-minute round (just before the camera captures) and with the Read now button.
 */
export async function GET(request: Request) {
  const refused = await guard(request, false);
  if (refused) return refused;
  return NextResponse.json({ accounts: await sensorAccountsStatus() }, { headers });
}

const connect = z.object({ provider, apiKey: z.string().max(100).optional(), email: z.string().max(254).optional(), password: z.string().max(200).optional() });

/** Connect an account: Govee with its API key, SensorPush with email and password. */
export async function POST(request: Request) {
  const refused = await guard(request, true);
  if (refused) return refused;
  const input = connect.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose Govee or SensorPush and fill in the boxes." }, { status: 400, headers });
  try {
    const sensors = await connectSensorAccount(input.data.provider, input.data);
    await pollSensorAccounts(true).catch(() => 0);
    return NextResponse.json({ connected: true, sensors, accounts: await sensorAccountsStatus() }, { headers });
  } catch (error) {
    if (error instanceof SensorAccountError) return NextResponse.json({ error: error.message }, { status: 400, headers });
    return NextResponse.json({ error: "Could not connect the account. Try again." }, { status: 503, headers });
  }
}

const choose = z.object({ provider, on: z.array(z.string().max(120)).max(40), readNow: z.boolean().optional() });

/** Tick which sensors are read, and optionally read them now. */
export async function PATCH(request: Request) {
  const refused = await guard(request, true);
  if (refused) return refused;
  const input = choose.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose the sensors to use." }, { status: 400, headers });
  if (!await chooseSensors(input.data.provider, input.data.on)) return NextResponse.json({ error: "That account is not connected." }, { status: 404, headers });
  if (input.data.readNow) await pollSensorAccounts(true).catch(() => 0);
  return NextResponse.json({ saved: true, accounts: await sensorAccountsStatus() }, { headers });
}

/** Disconnect an account. Readings already taken stay in the farm's records. */
export async function DELETE(request: Request) {
  const refused = await guard(request, true);
  if (refused) return refused;
  const input = z.object({ provider }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose the account to disconnect." }, { status: 400, headers });
  await disconnectSensorAccount(input.data.provider);
  return NextResponse.json({ disconnected: true, accounts: await sensorAccountsStatus() }, { headers });
}
