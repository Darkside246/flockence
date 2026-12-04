// Directive §50: consistent loading, empty and error states. A page's records are "loading", "ready" or "failed", and
// the empty message ("No flocks yet") is shown only when they are ready and there are none. A failed load never looks
// like an empty farm: before this, several pages read the error body as if it were the list and showed "No data".

/**
 * Fetch one list of records. Throws with the server's own message when the request fails or the answer is not a list,
 * so the page can say what went wrong and offer to try again.
 * @param {string} url
 * @param {string} what  what is being loaded, for the message ("flocks", "inventory")
 * @param {typeof fetch} [fetchImpl]
 */
export async function loadList(url, what, fetchImpl = fetch) {
  let response;
  try { response = await fetchImpl(url, { cache: "no-store" }); }
  catch { throw new Error(`Your ${what} could not be loaded. Check the connection and try again.`); }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error((body && typeof body.error === "string" && body.error) || `Your ${what} could not be loaded (${response.status}).`);
  if (!Array.isArray(body)) throw new Error(`Your ${what} could not be read. Try again.`);
  return body;
}

/** "loading" | "ready" | "failed" from whether the records arrived and whether there was an error. */
export function loadStatus(records, error) {
  if (error) return "failed";
  return records == null ? "loading" : "ready";
}
