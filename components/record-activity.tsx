"use client";

import Link from "next/link";
import { tabListKeys } from "@/lib/tab-keys.mjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSession } from "@/components/auth-gate";
import { ProposalCard, QuickLogPanel, entryAfterError, localToday, newId, saveEntry, type Card, type Entry, type Feed, type Flock } from "@/components/quick-log";
import { DayRecordsNotice } from "@/components/day-records-notice";
import { activitiesFor, feedPreview, lossPreview, type Activity } from "@/lib/record-activity.mjs";

/**
 * Record activity (Flockence 2.0 Phase 7a, directive §38): one button in the shell for every farm activity.
 * - Common records (losses, weights, feed put out, eggs collected, expenses) are recorded here, in a short form that
 *   fills in what Flockence already knows (today's date, the only matching flock) and shows what saving will do
 *   (live birds after a loss, feed left in the store) from the flock and feed ledgers.
 * - Everything else opens the page and tab that already records it, so each activity keeps one transaction path.
 * - "Say or type it" is Quick log: the same forms, filled from a spoken or typed note.
 * Saving uses saveEntry from Quick log, so a record made here goes through the same route, checks and retry key as
 * the page form.
 */
type Context = { flocks: Flock[]; feeds: Feed[]; aiAvailable: boolean; role: string };
type Mode = "choose" | "note";

function blankEntry(activity: Activity, flocks: Flock[], keep?: Entry): Entry {
  const type = activity.entry!;
  const fits = flocks.filter((f) => type !== "EGGS" || f.productionType === "LAYER");
  const base: Entry = { type, date: keep?.date ?? localToday(), flockId: keep?.flockId ?? (fits.length === 1 ? fits[0].id : null), missing: [], source: "form", text: "" };
  if (type === "MORTALITY") return { ...base, kind: "DIED", quantity: "", reason: "" };
  if (type === "FEED") return { ...base, amount: "", unit: (keep?.unit as string) ?? "BAG", feedProductId: keep?.feedProductId ?? null };
  if (type === "WEIGHT") return { ...base, quantity: "", avgWeightKg: "" };
  if (type === "EGGS") return { ...base, totalEggs: "", brokenEggs: "", crackedEggs: "", dirtyEggs: "", floorEggs: "" };
  return { ...base, flockId: null, amount: "", description: "", category: "General" };
}

/** Live birds for a flock on a date, from the flock ledger (the same number every page uses). */
function useLiveBirds(flockId: string | null | undefined, date: string, wanted: boolean) {
  const [live, setLive] = useState<{ key: string; value: number | null; error: string }>({ key: "", value: null, error: "" });
  const key = wanted && flockId && date ? flockId + "|" + date : "";
  useEffect(() => {
    if (!key) return;
    let stale = false;
    fetch("/api/flock-ledger?" + new URLSearchParams({ batchId: String(flockId), date }), { cache: "no-store" })
      .then((r) => r.json().catch(() => null))
      .then((d) => { if (!stale) setLive({ key, value: d?.ok && Number.isSafeInteger(d.live) ? d.live : null, error: d?.ok ? "" : (d?.error ?? "The flock's bird numbers do not add up. Check its records.") }); })
      .catch(() => { if (!stale) setLive({ key, value: null, error: "Could not read the flock's bird numbers." }); });
    return () => { stale = true; };
  }, [key, flockId, date]);
  return live.key === key ? live : { value: null, error: "" };
}

function ActivityForm({ activity, context, canExpense, onBack, onDone }: { activity: Activity; context: Context; canExpense: boolean; onBack: () => void; onDone: () => void }) {
  // The retry key is made once per form, so pressing Save again after a lost connection cannot save twice.
  const [card, setCard] = useState<Card>(() => ({ key: newId(), entry: blankEntry(activity, context.flocks), state: "open", error: "", submissionId: newId() }));
  const [storeKg, setStoreKg] = useState<number | null>(null);
  const e = card.entry;
  const live = useLiveBirds(e.flockId, e.date, e.type === "MORTALITY" || e.type === "EGGS" || e.type === "WEIGHT");

  useEffect(() => {
    if (e.type !== "FEED") return;
    fetch("/api/feed-ledger", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (typeof d?.store?.inStoreKg === "number") setStoreKg(d.store.inStoreKg); }).catch(() => {});
  }, [e.type, card.state]);

  async function save() {
    setCard((c) => ({ ...c, state: "saving", error: "" }));
    try { await saveEntry(card.entry, card.submissionId); setCard((c) => ({ ...c, state: "saved" })); }
    catch (err) { setCard((c) => ({ ...c, state: "open", entry: entryAfterError(c.entry, err), error: err instanceof Error ? err.message : "Could not save." })); }
  }
  function another() {
    setCard({ key: newId(), entry: blankEntry(activity, context.flocks, card.entry), state: "open", error: "", submissionId: newId() });
  }

  const flock = context.flocks.find((f) => f.id === e.flockId);
  const bagKg = context.feeds.find((f) => f.id === e.feedProductId)?.bagKg ?? null;
  const loss = e.type === "MORTALITY" ? lossPreview(live.value, e.quantity) : null;
  const feed = e.type === "FEED" ? feedPreview(storeKg, e.amount, String(e.unit), bagKg) : null;
  const facts: string[] = [];
  if (flock?.house) facts.push("House: " + flock.house);
  if (live.value != null && !loss) facts.push(`${live.value} birds in this flock on ${e.date}`);
  if (e.type === "FEED" && storeKg != null && !feed) facts.push(`${storeKg} kg in the feed store`);

  const extra = card.state === "saved" ? null : <div className="record-activity-known" aria-live="polite">
    {facts.length > 0 && <p className="quicklog-hint">{facts.join(" · ")}</p>}
    {loss && <p className={loss.ok ? "record-activity-effect" : "quicklog-missing"}>{loss.message}</p>}
    {feed && <p className={feed.short ? "quicklog-missing" : "record-activity-effect"}>{feed.message}</p>}
    {live.error && e.type !== "EXPENSE" && <p className="quicklog-missing">{live.error}</p>}
    {e.type !== "EXPENSE" && <DayRecordsNotice batchId={e.flockId} date={e.date} type={e.type} revision={card.key} />}
  </div>;

  return <div className="record-activity-form">
    <button type="button" className="button record-activity-back" onClick={onBack}>← All activities</button>
    <ProposalCard card={card} flocks={context.flocks} feeds={context.feeds} canExpense={canExpense} extra={extra} skipLabel="Cancel"
      onChange={(entry) => setCard((c) => ({ ...c, entry, error: "" }))} onSave={() => void save()} onSkip={onBack} />
    {card.state === "saved" && <div className="ds-actions">
      <button type="button" className="button button-primary" onClick={another}>Record another</button>
      <button type="button" className="button" onClick={onDone}>Done</button>
    </div>}
  </div>;
}

/**
 * Where the Record activity button sits. It is part of the navigation, never floating over a page (owner rule, 4 Dec
 * 2026: a floating button never covers content): under Search in the sidebar on computers and tablets, and in the
 * middle of the bottom bar on phones. The dialog opens on top of everything, outside the navigation.
 */
export function RecordActivity({ placement }: { placement: "sidebar" | "bar" }) {
  const session = useSession();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("choose");
  const [chosen, setChosen] = useState<Activity | null>(null);
  const [context, setContext] = useState<Context | null>(null);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const dialog = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => { setOpen(false); setChosen(null); setMode("choose"); trigger.current?.focus(); }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => { if (ev.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    dialog.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);
  useEffect(() => {
    if (!open) return;
    let stale = false;
    setError("");
    fetch("/api/quick-log", { cache: "no-store" })
      .then(async (r) => { const d = await r.json().catch(() => null); if (!r.ok || !d) throw new Error(d?.error ?? "Could not load the farm's flocks."); return d as Context; })
      .then((d) => { if (!stale) setContext(d); })
      .catch((err) => { if (!stale) setError(err instanceof Error ? err.message : "Could not load the farm's flocks."); });
    return () => { stale = true; };
  }, [open]);

  if (!session || session.role === "READ_ONLY") return null;
  const canExpense = session.role === "OWNER" || session.role === "MANAGER";
  const groups = activitiesFor(session, { productionTypes: context?.flocks.map((f) => f.productionType) ?? [] });

  return <>
    <button ref={trigger} type="button" className={"record-activity-trigger record-activity-" + placement} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Record activity">
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg>
      <span>{placement === "bar" ? "Record" : "Record activity"}</span>
    </button>
    {open && createPortal(<div className="command-backdrop" role="presentation" onMouseDown={close}>
      <div ref={dialog} className="quicklog-panel" role="dialog" aria-modal="true" aria-labelledby="record-activity-title" onMouseDown={(ev) => ev.stopPropagation()}>
        <div className="section-head"><div><h2 id="record-activity-title">Record activity</h2><p className="muted">Record what happened once. Flockence updates the flock, stock and money pages from it.</p></div><button type="button" className="icon-button" aria-label="Close record activity" onClick={close}>✕</button></div>
        <div className="ds-tabs" role="tablist" aria-label="How to record" onKeyDown={tabListKeys}>
          <button type="button" role="tab" id="ra-tab-choose" aria-controls="ra-panel-choose" aria-selected={mode === "choose"} className="ds-tab" data-autofocus onClick={() => setMode("choose")}>Choose an activity</button>
          <button type="button" role="tab" id="ra-tab-note" aria-controls="ra-panel-note" aria-selected={mode === "note"} className="ds-tab" onClick={() => setMode("note")}>Say or type it</button>
        </div>
        <div role="tabpanel" id="ra-panel-choose" aria-labelledby="ra-tab-choose" hidden={mode !== "choose"}>
          {error && <p className="quicklog-error" role="alert">{error}</p>}
          {!context && !error && <p className="quicklog-hint" role="status">Loading the farm's flocks…</p>}
          {context && chosen && <ActivityForm key={chosen.id} activity={chosen} context={context} canExpense={canExpense} onBack={() => setChosen(null)} onDone={close} />}
          {context && !chosen && <div className="record-activity-groups">
            {groups.map((g) => <section key={g.id} className="record-activity-group" aria-labelledby={"ra-group-" + g.id}>
              <h3 id={"ra-group-" + g.id}>{g.label}</h3>
              <ul>{g.items.map((a) => <li key={a.id}>{a.mode === "here"
                ? <button type="button" className="record-activity-item" onClick={() => setChosen(a)}><span>{a.label}</span><small>Record here</small></button>
                : <Link className="record-activity-item" href={a.href!} onClick={close}><span>{a.label}</span><small>Opens its page</small></Link>}</li>)}</ul>
            </section>)}
            {context.flocks.length === 0 && <p className="quicklog-hint">No active flocks yet. Start a flock on the Flocks page to record bird, feed and egg activities.</p>}
          </div>}
        </div>
        <div role="tabpanel" id="ra-panel-note" aria-labelledby="ra-tab-note" hidden={mode !== "note"}>
          <QuickLogPanel canExpense={canExpense} />
        </div>
      </div>
    </div>, document.body)}
  </>;
}
