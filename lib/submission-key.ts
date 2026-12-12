/**
 * Retry keys on the screen side (inventory fix 2). Every save that records a farm event sends a `submissionId`. The same
 * details sent again (Save pressed again after the connection dropped) reuse the key, so the server returns the first
 * record instead of saving a second; once a save succeeds the key is forgotten, so a real second event with the same
 * details (two separate deaths of one bird, say) gets a new key and is saved.
 */
const open = new Map<string, string>();
const slot = (path: string, body: unknown) => path + " " + JSON.stringify(body);

/** The body with its retry key added (or kept, when the caller already chose one). */
export function withSubmissionKey<T extends object>(path: string, body: T): T & { submissionId: string } {
  const given = (body as { submissionId?: unknown }).submissionId;
  if (typeof given === "string" && given) return body as T & { submissionId: string };
  const id = slot(path, body);
  let key = open.get(id);
  if (!key) { key = crypto.randomUUID(); open.set(id, key); }
  return { ...body, submissionId: key };
}

/** After a successful save: the next save with the same details is a new event and gets a new key. */
export function forgetSubmissionKey(path: string, body: object) { open.delete(slot(path, body)); }

/** POST a farm event with its retry key; the key is forgotten once the save succeeds. */
export async function postEvent(path: string, body: object, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(path, { ...init, method: "POST", headers: { "Content-Type": "application/json", ...(init.headers ?? {}) }, body: JSON.stringify(withSubmissionKey(path, body)) });
  if (response.ok) forgetSubmissionKey(path, body);
  return response;
}
