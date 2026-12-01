"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Entity = "MortalityEvent" | "FeedPurchase" | "FeedUsage" | "SlaughterEvent";
type Row = { entity: Entity; id: string; date: string; title: string; detail: string; locked: string | null };

const KIND_LABEL: Record<string, string> = { DIED: "died", CULLED: "culled", MISSING: "missing" };
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const fromDailyCheck = (id: string) => id.startsWith("daily:") || id.startsWith("daily-died:") || id.startsWith("daily-culled:");

async function list<T>(url: string): Promise<T[]> {
  const r = await fetch(url, { cache: "no-store" });
  const d = await r.json().catch(() => []);
  return r.ok && Array.isArray(d) ? d : [];
}

/**
 * Recent losses, feed and slaughters, each with Cancel (owners and supervisors). Cancelling asks why, keeps the whole
 * record in the cancelled history, and the flock and feed totals follow at once. A slaughter whose meat has been used
 * is refused with the reason. Daily-check entries are changed on the check itself.
 */
export function RecentRecords({ canCancel, refreshKey = 0, onChanged }: { canCancel: boolean; refreshKey?: number; onChanged?: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [target, setTarget] = useState<Row | null>(null);

  const load = useCallback(async () => {
    try {
      const [losses, feed, bought, slaughter] = await Promise.all([
        list<{ id: string; date: string; quantity: number; kind?: string; reason?: string | null; batch?: { name: string } }>("/api/mortality"),
        list<{ id: string; date: string; quantityKg: number; feedType: string; batch?: { name: string } }>("/api/feed-usage"),
        list<{ id: string; date: string; feedType: string; bagSizeKg: string | number; quantityBags: string | number }>("/api/feed"),
        list<{ id: string; date: string; sentQuantity: number; slaughtered: number; batch?: { name: string } }>("/api/slaughter"),
      ]);
      const all: Row[] = [
        ...losses.slice(0, 15).map((l) => ({ entity: "MortalityEvent" as const, id: l.id, date: l.date, title: `${l.quantity} ${KIND_LABEL[l.kind ?? "DIED"] ?? "lost"}`, detail: [l.batch?.name, l.reason].filter(Boolean).join(" · "), locked: fromDailyCheck(l.id) ? "From a daily check: change it there" : null })),
        ...feed.slice(0, 15).map((f) => ({ entity: "FeedUsage" as const, id: f.id, date: f.date, title: `${f.quantityKg} kg ${f.feedType} put out`, detail: f.batch?.name ?? "", locked: fromDailyCheck(f.id) ? "From a daily check: change it there" : null })),
        ...bought.slice(0, 10).map((b) => ({ entity: "FeedPurchase" as const, id: b.id, date: b.date, title: `${Number(b.quantityBags)} × ${Number(b.bagSizeKg)} kg ${b.feedType} bought`, detail: "Feed purchase", locked: null })),
        ...slaughter.slice(0, 10).map((s) => ({ entity: "SlaughterEvent" as const, id: s.id, date: s.date, title: `${s.sentQuantity} sent to slaughter`, detail: [s.batch?.name, `${s.slaughtered} slaughtered`].filter(Boolean).join(" · "), locked: null })),
      ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 25);
      setRows(all); setError("");
    } catch { setError("Recent records could not be loaded."); }
  }, []);
  useEffect(() => { void load(); }, [load, refreshKey]);

  return <section className="card recent-records">
    <div className="section-head"><div><h3>Recent records</h3><p>Entered something by mistake? Cancel it with a reason. It is kept in the history, and the bird and feed totals follow.</p></div></div>
    {error && <p className="notice" role="alert">{error}</p>}
    {!rows && !error && <p className="muted" role="status">Loading…</p>}
    {rows && rows.length === 0 && <p className="muted">Nothing recorded yet.</p>}
    {rows && rows.length > 0 && <ul className="record-list">{rows.map((r) => <li key={r.entity + r.id} className="record-row">
      <span className="record-date">{day(r.date)}</span>
      <span className="record-main"><strong>{r.title}</strong>{r.detail && <small>{r.detail}</small>}</span>
      <span className="record-action">{!canCancel ? null : r.locked ? <small className="muted">{r.locked}</small> : <button type="button" className="button" onClick={() => setTarget(r)}>Cancel</button>}</span>
    </li>)}</ul>}
    <CancelDialog row={target} onClose={() => setTarget(null)} onDone={() => { setTarget(null); void load(); onChanged?.(); }} />
  </section>;
}

function CancelDialog({ row, onClose, onDone }: { row: Row | null; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [result, setResult] = useState("");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (row && !d.open) { setReason(""); setError(""); setResult(""); d.showModal(); }
    if (!row && d.open) d.close();
  }, [row]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!row || busy || reason.trim().length < 3) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/records/void", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity: row.entity, id: row.id, reason: reason.trim() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "That could not be cancelled.");
      setResult(d.liveBirdsNow != null ? `Cancelled. ${d.liveBirdsNow} live birds in the flock now.` : d.stockLotsReversed ? `Cancelled, and ${d.stockLotsReversed} stock lot reversed.` : "Cancelled.");
      setTimeout(onDone, 900);
    } catch (err) { setError(err instanceof Error ? err.message : "That could not be cancelled."); } finally { setBusy(false); }
  }

  return <dialog ref={ref} className="ui-dialog" aria-labelledby="cancel-record-title" onClose={onClose} onCancel={(e) => { if (busy) e.preventDefault(); }}>
    <form onSubmit={submit}>
      <h3 id="cancel-record-title">Cancel this record?</h3>
      {row && <p><strong>{row.title}</strong> on {day(row.date)}{row.detail ? ` (${row.detail})` : ""}.</p>}
      {row?.entity === "SlaughterEvent" && <p className="muted">The birds go back to the flock and the meat stock it made is reversed. If any of that meat has been sold or moved, it cannot be cancelled until those records are corrected.</p>}
      <label>Why is it being cancelled?<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="For example: entered against the wrong flock" required autoFocus /></label>
      {error && <p className="dialog-error" role="alert">{error}</p>}
      {result && <p className="notice" role="status">{result}</p>}
      <div className="dialog-actions">
        <button type="button" onClick={onClose} disabled={busy}>Keep it</button>
        <button type="submit" className="button button-danger" disabled={busy || reason.trim().length < 3 || Boolean(result)}>{busy ? "Cancelling…" : "Cancel record"}</button>
      </div>
    </form>
  </dialog>;
}
