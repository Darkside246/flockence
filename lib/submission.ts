import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/farm-scope";
import { KEY_REUSED_MESSAGE, MISSING_KEY_MESSAGE, payloadHash, submissionKeyFrom } from "@/lib/submission-rules.mjs";

/**
 * Retry keys for routes that create farm events (inventory fix 2). The key sent with a save is kept in
 * SubmissionReceipt, unique per farm, with the record it made. A resend with the same key gets that record's id back
 * (status 200) instead of making a second record; the same key with different details is refused (409).
 *
 * In a route:
 *   const submission = requireSubmissionKey(input); if (submission.response) return submission.response;
 *   const earlier = await earlierSubmission(submission.key, "Entity", input); if (earlier) return earlier;
 *   ...inside the transaction that creates the record:
 *   await claimSubmission(tx, submission.key, "Entity", input);      // first, after any flock lock
 *   await keepSubmission(tx, submission.key, "Entity", row.id, input); // last, before returning
 *   ...and first in the catch:  const keyed = submissionErrorResponse(error); if (keyed) return keyed;
 */
type Tx = Prisma.TransactionClient;

/** Same key, different details: refused, never saved as a second record. */
export class SubmissionKeyReused extends Error { constructor() { super(KEY_REUSED_MESSAGE); } }
/** Same key, same details, already saved (found inside the transaction, when two copies arrive at once). */
export class SubmissionRepeated extends Error { id: string; constructor(id: string) { super("SUBMISSION_REPEATED"); this.id = id; } }

/** The request's retry key, or a 400 response when it is missing. */
export function requireSubmissionKey(input: unknown, headers?: HeadersInit): { key: string; response: null } | { key: null; response: NextResponse } {
  const key = submissionKeyFrom(input);
  return key ? { key, response: null } : { key: null, response: NextResponse.json({ error: MISSING_KEY_MESSAGE, code: "SUBMISSION_KEY_REQUIRED" }, { status: 400, headers }) };
}

function repeated(id: string, headers?: HeadersInit) {
  return NextResponse.json({ id, repeated: true }, { status: 200, headers });
}

async function receiptFor(db: Tx | typeof prisma, key: string, entity: string, input: unknown) {
  const receipt = await db.submissionReceipt.findUnique({ where: { farmId_key: { farmId: currentFarmId(), key } } });
  if (!receipt) return null;
  if (receipt.entity !== entity || receipt.payloadHash !== payloadHash(input)) throw new SubmissionKeyReused();
  return receipt.entityId;
}

/** Before any checks: a resend of a save already made gets its record id back (200); a reused key gets a 409. */
export async function earlierSubmission(key: string, entity: string, input: unknown, headers?: HeadersInit) {
  try {
    const id = await receiptFor(prisma, key, entity, input);
    return id ? repeated(id, headers) : null;
  } catch (error) {
    return submissionErrorResponse(error, headers);
  }
}

/** Inside the creating transaction: holds the key until the transaction ends, and stops if it already made a record. */
export async function claimSubmission(tx: Tx, key: string, entity: string, input: unknown) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"submission:" + currentFarmId() + ":" + key}, 0))::text`;
  const id = await receiptFor(tx, key, entity, input);
  if (id) throw new SubmissionRepeated(id);
}

/** Last in the creating transaction: remember which record this key made. */
export async function keepSubmission(tx: Tx, key: string, entity: string, entityId: string, input: unknown) {
  await tx.submissionReceipt.create({ data: { farmId: currentFarmId(), key, entity, entityId, payloadHash: payloadHash(input) } });
}

/** One record per key, for a route whose save is a single create. */
export async function createOnce<T extends { id: string }>(key: string, entity: string, input: unknown, create: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await claimSubmission(tx, key, entity, input);
    const row = await create(tx);
    await keepSubmission(tx, key, entity, row.id, input);
    return row;
  });
}

/** The response for a repeated or reused key, or null for any other error. */
export function submissionErrorResponse(error: unknown, headers?: HeadersInit) {
  if (error instanceof SubmissionRepeated) return repeated(error.id, headers);
  if (error instanceof SubmissionKeyReused) return NextResponse.json({ error: error.message, code: "SUBMISSION_KEY_REUSED" }, { status: 409, headers });
  return null;
}
