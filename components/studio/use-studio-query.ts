"use client";

import { useEffect, useRef, useState } from "react";
import type { Query, Result } from "@/lib/studio-rules.mjs";

export type QueryAnswer = { current: Result; comparison: Result | null; scope: string; demo: boolean; preparedAt: string; programme: { id: string; name: string } | null };

// Answers are kept for this page visit only (never across users or reloads), so the same widget twice asks once.
const answers = new Map<string, Promise<QueryAnswer>>();

/** One query's answer, shared with any widget asking the same thing on this page visit. */
export function fetchAnswer(query: Query, scope: string): Promise<QueryAnswer> { return ask(query, scope); }

function ask(query: Query, scope: string, signal?: AbortSignal): Promise<QueryAnswer> {
  const key = JSON.stringify({ query, scope });
  const known = answers.get(key);
  if (known) return known;
  const p = fetch("/api/studio/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, scope }), signal })
    .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "The figures could not be loaded."); return d as QueryAnswer; });
  answers.set(key, p);
  p.catch(() => answers.delete(key));
  return p;
}

/** A query's answer, loaded only while `enabled` (for example once the widget is on screen). Stale answers are dropped. */
export function useStudioQuery(query: Query | null, scope: string, enabled = true) {
  const [state, setState] = useState<{ data: QueryAnswer | null; error: string; loading: boolean }>({ data: null, error: "", loading: false });
  const key = query ? JSON.stringify({ query, scope }) : "";
  const latest = useRef(key);
  useEffect(() => {
    latest.current = key;
    if (!query || !enabled) return;
    setState((s) => ({ ...s, loading: true, error: "" }));
    ask(query, scope).then((data) => { if (latest.current === key) setState({ data, error: "", loading: false }); })
      .catch((e: Error) => { if (latest.current === key) setState({ data: null, error: e.message, loading: false }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return state;
}

/** True once the element has come near the screen (then stays true): heavy widgets load only when needed. */
export function useNearScreen<T extends Element>(margin = "200px") {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: margin });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near, margin]);
  return [ref, near] as const;
}
