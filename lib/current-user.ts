import type { FarmRole } from "@/lib/farm-roles";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { sessionCookieFromRequest, sessionFromToken } from "@/lib/auth";
import { beginRequestScope, setRequestFarm, setRequestSource } from "@/lib/farm-scope";
import { entrySource } from "@/lib/record-integrity-rules.mjs";
import { farmLockedForDeletion } from "@/lib/farm-deletion";

export async function requireCurrentUser(request: Request) {
  // The farm of this request (many farms on one server): opened before the first await so the calling route shares
  // it, and filled in only from a valid session. Until then every farm query is refused.
  const scope = beginRequestScope();
  const token = sessionCookieFromRequest(request);
  const session = token ? await sessionFromToken(token) : null;
  const sessionUserId = session?.userId ?? null;

  // No sign-in, no user, in every mode (security review 2026-11-01). There used to be a development shortcut that
  // signed every request in as the owner whenever NODE_ENV was not "production" and trusted an x-user-id header, so a
  // dev server reachable on a network showed the camera feed to anyone; a Host-header check cannot make it safe
  // (the caller controls that header), so it is gone. Sign in with the owner account (scripts/bootstrap-local-owner.mjs).
  const userId = sessionUserId || null;
  if (!userId || !session) throw new Error("AUTH_REQUIRED");
  setRequestFarm(scope, session.farmId);
  await ensureFarm();
  const user = await prisma.user.findFirst({ where: { id: userId, farmId: currentFarmId() }, select: { id: true, farmId: true, name: true, email: true, role: true } });
  if (!user) throw new Error("USER_NOT_FOUND");
  // A farm scheduled for deletion is locked: only its owner can still sign in, to download the data or cancel.
  if (user.role !== "OWNER" && await farmLockedForDeletion(user.farmId)) throw new Error("FARM_LOCKED");
  // Who and how (inventory fix 3): records this request saves carry this person and channel. A page can only say it is
  // Quick log (and whether an AI reading was checked), which lowers how much the record is trusted, never raises it.
  const source = entrySource(request.headers.get("x-flockence-entry"));
  setRequestSource(scope, user.id, source.channel, source.provenance);
  return user;
}

export function authError(error: unknown) {
  const code = error instanceof Error ? error.message : "";
  if (code === "AUTH_REQUIRED") return new Response(JSON.stringify({ error: "Sign-in is required." }), { status: 401, headers: { "Content-Type": "application/json" } });
  if (code === "FARM_LOCKED") return new Response(JSON.stringify({ error: "This farm is scheduled for deletion. Only the farm owner can sign in now." }), { status: 423, headers: { "Content-Type": "application/json" } });
  if (code === "USER_NOT_FOUND") return new Response(JSON.stringify({ error: "User account was not found." }), { status: 403, headers: { "Content-Type": "application/json" } });
  return null;
}

/** Authenticate browser/API requests without leaking thrown auth errors to route handlers. */
export async function currentUserOrResponse(request: Request) {
  try {
    return { user: await requireCurrentUser(request), response: null };
  } catch (error) {
    const response = authError(error);
    return {
      user: null,
      response: response ?? new Response(JSON.stringify({ error: "Unable to verify the current account." }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    };
  }
}

export type FarmAccessRole = FarmRole;

/** Enforce write permissions at the API boundary, not only by hiding UI controls. */
export async function currentUserOrRoleResponse(
  request: Request,
  allowedRoles: readonly FarmAccessRole[] = ["OWNER", "MANAGER", "WORKER"],
) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session;
  if (!allowedRoles.includes(session.user.role as FarmAccessRole)) {
    return {
      user: null,
      response: new Response(JSON.stringify({ error: "Your farm role does not have permission to perform this action." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      }),
    };
  }
  return session;
}
