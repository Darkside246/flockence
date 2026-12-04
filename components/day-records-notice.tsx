"use client";

import { useEffect, useState } from "react";
import { dayRecordsNotice, type DaySummary } from "@/lib/day-records.mjs";

/**
 * Says what is already recorded for a flock on a day (directive §13: previously recorded values are shown apart from
 * today's observation, never prefilled into it). Shown on every form that can record the same loss, feed or weight,
 * so a farmer who used Record activity in the morning does not count the same birds again in the daily check.
 * Read-only; if the request fails (offline, for example) nothing is shown and the form works as before.
 */
export function DayRecordsNotice({ batchId, date, type, revision = 0 }: { batchId: string | null | undefined; date: string; type: string; revision?: number | string }) {
  const key = batchId && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${batchId}|${date}|${revision}` : "";
  const [state, setState] = useState<{ key: string; summary: DaySummary | null }>({ key: "", summary: null });
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    fetch("/api/day-records?" + new URLSearchParams({ batchId: String(batchId), date }), { cache: "no-store", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setState({ key, summary: d?.losses ? d as DaySummary : null }))
      .catch(() => { if (!controller.signal.aborted) setState({ key, summary: null }); });
    return () => controller.abort();
  }, [key, batchId, date]);
  const message = state.key === key ? dayRecordsNotice(state.summary, type, date) : null;
  return message ? <p className="notice day-records-notice" role="status">{message}</p> : null;
}
