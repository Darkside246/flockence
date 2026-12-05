"use client";
import { useRef, useState } from "react";
import { createSubmitGate } from "@/lib/submit-once.mjs";

/**
 * Directive §52: one submission at a time. `once(handler)` wraps a form's onSubmit so a second submit while the first is
 * saving is ignored; `busy` disables the submit button and shows "Saving…" meanwhile.
 *   const { busy, once } = useSubmitOnce();
 *   <form onSubmit={once(save)}> … <button disabled={busy}>{busy ? "Saving…" : "Save"}</button>
 */
export function useSubmitOnce() {
  const [busy, setBusy] = useState(false);
  const gate = useRef<ReturnType<typeof createSubmitGate> | null>(null);
  if (!gate.current) gate.current = createSubmitGate(setBusy);
  return { busy, once: gate.current.wrap };
}
