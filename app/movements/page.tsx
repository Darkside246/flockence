"use client";
import { postEvent } from "@/lib/submission-key";
import { formatDateTime } from "@/lib/ds-format.mjs";
import { tabListKeys } from "@/lib/tab-keys.mjs";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Nav } from "@/components/nav";
import { PageActions } from "@/components/page-actions";
import { InventoryOpsNav } from "@/components/inventory-operations";
import { useSession } from "@/components/auth-gate";
import { useAsk } from "@/components/ask-dialog";
import "./movements.css";

type Batch = { id: string; name: string; status?: string };
type Transfer = {
  id: string; reference: string; kind: "BIRDS" | "FEED"; role: "SENDER" | "RECEIVER"; external: boolean; counterpartName: string | null;
  quantity: number; unit: string; date: string; state: string; receivedQuantity: number | null; unresolved: number | null;
  otherSideReason: string | null; discrepancyReason: string | null; feedType: string | null; deadOnArrival?: number; returnedConfirmed?: number;
};
type Period = { countedAt: string | null; countedKg: number | null; reason: string | null; status: string; bookKg: number | null; varianceKg: number | null };
type Feed = { feedType: string; periods: Period[] };

const tabs = [["lineage", "Split or merge"], ["transfers", "Transfers"], ["feed", "Feed counts"]] as const;
type Tab = typeof tabs[number][0];
const today = () => new Date().toISOString().slice(0, 10);
const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const DISCREPANCY = [["DIED_IN_TRANSIT", "Died on the way"], ["REJECTED_RETURNED", "Refused and sent back"], ["MISCOUNT", "Miscount"], ["LOST_OR_STOLEN", "Lost or stolen"], ["SPOILED", "Spoiled (feed)"], ["OTHER", "Other"]] as const;
const STATE_LABEL: Record<string, string> = { IN_TRANSIT: "In transit", RECEIVED: "Received", PARTIAL: "Partly received", REJECTED: "Refused", CANCELLED: "Cancelled", EXTERNAL: "Outside Flockence", PENDING: "In transit" };

async function send<T = Record<string, unknown>>(url: string, method: string, body?: unknown): Promise<T> {
  // Saves that record an event carry a retry key (inventory fix 2); a reversal (PATCH) is not a new event.
  const r = method === "POST" && body ? await postEvent(url, body as object, { cache: "no-store" }) : await fetch(url, { method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error || "That did not save.");
  return d as T;
}

/**
 * AgriData movements (behind AGRIDATA_ENABLED): split or merge flocks, send and receive birds or feed between farms,
 * and count the feed in the store. Every figure comes from the farm's own records; nothing here is typed twice.
 */
export default function MovementsPage() {
  const session = useSession();
  const [tab, setTab] = useState<Tab>("lineage");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const loadBatches = useCallback(() => fetch("/api/batches", { cache: "no-store" }).then((r) => r.json()).then((b) => Array.isArray(b) && setBatches(b)).catch(() => {}), []);
  useEffect(() => {
    void loadBatches();
    fetch("/api/farm-transfers", { cache: "no-store" }).then((r) => setEnabled(r.status !== 404)).catch(() => setEnabled(false));
    // The §45 sub-navigation links here (#feed, #transfers); follow the hash when it changes too.
    const pick = () => { const h = window.location.hash.slice(1); if (tabs.some(([id]) => id === h)) setTab(h as Tab); };
    pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, [loadBatches]);
  const choose = (id: Tab) => { setTab(id); history.replaceState(null, "", "#" + id); };
  const active = batches.filter((b) => !b.status || b.status === "ACTIVE");
  const canManage = session?.role === "OWNER" || session?.role === "MANAGER";

  return <div className="shell">
    <header className="topbar"><div className="brand"><div><h1>Bird and feed movements</h1><p>Split or merge flocks, send birds or feed to another farm, and count the feed in the store. Every bird and kilogram stays accounted for.</p></div><PageActions path="/movements" /></div></header>
    <Nav />
    <main id="main" tabIndex={-1} className="main">
      <InventoryOpsNav />
      {enabled === false && <section className="card"><h3>Not switched on</h3><p className="muted">Bird and feed movements are not switched on for this server yet.</p></section>}
      {enabled && !canManage && <section className="card"><h3>Owners and supervisors only</h3><p className="muted">Ask the farm owner or a supervisor to record movements.</p></section>}
      {enabled && canManage && <>
        <div className="ds-tabs" role="tablist" aria-label="Movements" onKeyDown={tabListKeys}>{tabs.map(([id, label]) => <button key={id} type="button" role="tab" id={"tab-" + id} aria-controls={"panel-" + id} aria-selected={tab === id} className="ds-tab" onClick={() => choose(id)}>{label}</button>)}</div>
        <div role="tabpanel" id="panel-lineage" aria-labelledby="tab-lineage" hidden={tab !== "lineage"}><LineagePanel batches={active} onSaved={loadBatches} /></div>
        <div role="tabpanel" id="panel-transfers" aria-labelledby="tab-transfers" hidden={tab !== "transfers"}><TransfersPanel batches={active} onSaved={loadBatches} /></div>
        <div role="tabpanel" id="panel-feed" aria-labelledby="tab-feed" hidden={tab !== "feed"}><FeedPanel /></div>
      </>}
    </main>
  </div>;
}

// ---- Split or merge -------------------------------------------------------------------------------------------------

type Leg = { flock: string; name: string; birds: string };
function LineagePanel({ batches, onSaved }: { batches: Batch[]; onSaved: () => void }) {
  const [kind, setKind] = useState<"SPLIT" | "MERGE">("SPLIT");
  const [date, setDate] = useState(today());
  const [source, setSource] = useState("");
  const [legs, setLegs] = useState<Leg[]>([{ flock: "", name: "", birds: "" }]);
  const [target, setTarget] = useState<Leg>({ flock: "", name: "", birds: "" });
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const total = legs.reduce((s, l) => s + (Number(l.birds) || 0), 0);
  const setLeg = (i: number, patch: Partial<Leg>) => setLegs((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setMsg("");
    try {
      const body = kind === "SPLIT"
        ? { kind, date, sources: [{ batchId: source, quantity: total }], targets: legs.map((l) => ({ existingBatchId: l.flock || null, name: l.flock ? undefined : l.name, quantity: Number(l.birds) })) }
        : { kind, date, sources: legs.map((l) => ({ batchId: l.flock, quantity: Number(l.birds) })), targets: [{ existingBatchId: target.flock || null, name: target.flock ? undefined : target.name, quantity: total }] };
      const d = await send<{ balances: Record<string, number> }>("/api/flock-lineage", "POST", body);
      const named = (id: string) => batches.find((b) => b.id === id)?.name ?? "New flock";
      setMsg("Saved. " + Object.entries(d.balances).map(([id, n]) => `${named(id)}: ${n}`).join(" · "));
      setLegs([{ flock: "", name: "", birds: "" }]); setTarget({ flock: "", name: "", birds: "" }); onSaved();
    } catch (error) { setErr(error instanceof Error ? error.message : "That did not save."); } finally { setBusy(false); }
  }

  const flockSelect = (label: string, value: string, onChange: (v: string) => void, allowNew: boolean, required: boolean, exclude: string[] = []) =>
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} required={required}>
      <option value="">{allowNew ? "A new flock" : "Choose a flock"}</option>
      {batches.filter((b) => !exclude.includes(b.id) || b.id === value).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
    </select>;

  return <section className="card mv-card">
    <div className="section-head"><div><h3>Split or merge flocks</h3><p>Birds are moved, never created or lost. Earlier records stay as they were.</p></div></div>
    <form className="form" onSubmit={submit}>
      <fieldset className="sale-kind">
        <legend>What happened?</legend>
        <label className={kind === "SPLIT" ? "is-on" : ""}><input type="radio" name="lin-kind" checked={kind === "SPLIT"} onChange={() => setKind("SPLIT")} /><span><strong>Split a flock</strong><small>Some birds moved out into other flocks.</small></span></label>
        <label className={kind === "MERGE" ? "is-on" : ""}><input type="radio" name="lin-kind" checked={kind === "MERGE"} onChange={() => setKind("MERGE")} /><span><strong>Merge flocks</strong><small>Birds from several flocks joined one.</small></span></label>
      </fieldset>
      <div className="mv-row"><label>Date<input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required /></label>
        {kind === "SPLIT" && <label>Flock the birds leave<span>{flockSelect("Flock the birds leave", source, setSource, false, true)}</span></label>}</div>
      <div className="mv-legs">
        <div className="mv-legs-head"><span>{kind === "SPLIT" ? "Into" : "From"}</span><span>Birds</span><span /></div>
        {legs.map((l, i) => <div className="mv-leg" key={i}>
          <div className="mv-leg-flock">
            {flockSelect(kind === "SPLIT" ? "Into flock" : "From flock", l.flock, (v) => setLeg(i, { flock: v }), kind === "SPLIT", kind === "MERGE", [source, ...(kind === "MERGE" ? [target.flock] : [])])}
            {kind === "SPLIT" && !l.flock && <input aria-label="New flock name" placeholder="New flock name" value={l.name} onChange={(e) => setLeg(i, { name: e.target.value })} maxLength={120} />}
          </div>
          <input aria-label="Birds" type="number" min="1" step="1" value={l.birds} onChange={(e) => setLeg(i, { birds: e.target.value })} required />
          <button type="button" className="button" onClick={() => setLegs((ls) => ls.filter((_, j) => j !== i))} disabled={legs.length === 1} aria-label="Remove this line">✕</button>
        </div>)}
        <button type="button" className="button mv-add" onClick={() => setLegs((ls) => [...ls, { flock: "", name: "", birds: "" }])}>+ Add {kind === "SPLIT" ? "another flock" : "another source flock"}</button>
      </div>
      {kind === "MERGE" && <div className="mv-row"><label>Into<span>{flockSelect("Into flock", target.flock, (v) => setTarget({ ...target, flock: v }), true, false, legs.map((l) => l.flock))}</span></label>
        {!target.flock && <label>New flock name<input value={target.name} onChange={(e) => setTarget({ ...target, name: e.target.value })} maxLength={120} placeholder="Merged flock" /></label>}</div>}
      <p className="mv-total">{total} birds {kind === "SPLIT" ? "move out" : "move in"}</p>
      {err && <p className="dialog-error" role="alert">{err}</p>}
      {msg && <p className="notice" role="status">{msg}</p>}
      <button type="submit" className="button button-primary" disabled={busy || total < 1}>{busy ? "Saving…" : kind === "SPLIT" ? "Record split" : "Record merge"}</button>
    </form>
    <RecentLineages batches={batches} refreshKey={msg} onChanged={onSaved} />
  </section>;
}

type Lineage = { id: string; kind: string; date: string; reversedAt: string | null; reverseReason: string | null; canReverse: boolean; blocker: string | null; legs: Array<{ batchId: string; type: string; quantity: number; voidedAt: string | null }>; created: Array<{ id: string; name: string; initialChicks: number }> };
/** Recent splits and merges. Reverse works only while nothing was recorded on their flocks since. */
function RecentLineages({ batches, refreshKey, onChanged }: { batches: Batch[]; refreshKey: string; onChanged: () => void }) {
  const [rows, setRows] = useState<Lineage[] | null>(null), [err, setErr] = useState("");
  const load = useCallback(() => send<{ lineages: Lineage[] }>("/api/flock-lineage", "GET").then((d) => setRows(d.lineages)).catch((e) => setErr(e.message)), []);
  useEffect(() => { void load(); }, [load, refreshKey]);
  const name = (id: string) => batches.find((b) => b.id === id)?.name ?? "a flock";
  const [ask, dialog] = useAsk();
  async function reverse(l: Lineage) {
    const reason = await ask({ title: l.kind === "SPLIT" ? "Reverse this split?" : "Reverse this merge?", detail: "The birds go back where they were, and any flock it created is removed (kept in the cancelled history).", label: "Why is it being reversed?", confirm: "Reverse", danger: true });
    if (!reason) return;
    try { await send("/api/flock-lineage", "PATCH", { lineageId: l.id, reason: reason.trim() }); await load(); onChanged(); } catch (e) { setErr(e instanceof Error ? e.message : "That did not work."); }
  }
  if (!rows?.length) return null;
  return <div className="mv-lineages"><h4>Recent splits and merges</h4>{dialog}
    {err && <p className="dialog-error" role="alert">{err}</p>}
    <ul className="record-list">{rows.map((l) => <li key={l.id} className="record-row">
      <span className="record-date">{new Date(l.date).toLocaleDateString()}</span>
      <span className="record-main"><strong>{l.kind === "SPLIT" ? "Split" : "Merge"}: {l.legs.filter((g) => g.type === "LINEAGE_OUT").map((g) => `${g.quantity} from ${name(g.batchId)}`).join(", ")}{l.created.length ? ` into ${l.created.map((c) => c.name).join(", ")}` : ""}</strong>
        <small>{l.reversedAt ? `Reversed: ${l.reverseReason ?? ""}` : l.blocker ?? "Can be reversed"}</small></span>
      <span className="record-action">{l.canReverse && <button type="button" className="button" onClick={() => void reverse(l)}>Reverse</button>}</span>
    </li>)}</ul>
  </div>;
}

// ---- Transfers --------------------------------------------------------------------------------------------------------

function TransfersPanel({ batches, onSaved }: { batches: Batch[]; onSaved: () => void }) {
  const [rows, setRows] = useState<Transfer[] | null>(null);
  const [listErr, setListErr] = useState("");
  const load = useCallback(() => send<{ transfers: Transfer[] }>("/api/farm-transfers", "GET").then((d) => { setRows(d.transfers); setListErr(""); }).catch((e) => setListErr(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  const after = () => { void load(); onSaved(); };

  return <div className="mv-grid">
    <SendTransfer batches={batches} onSaved={after} />
    <ReceiveTransfer batches={batches} onSaved={after} />
    <section className="card mv-wide">
      <div className="section-head"><div><h3>Transfers</h3><p>What this farm sent and received, with what the other farm reports. Shortfalls stay visible until they are explained.</p></div></div>
      {listErr && <p className="notice" role="alert">{listErr}</p>}
      {rows && rows.length === 0 && <p className="muted">No transfers yet.</p>}
      {rows && rows.length > 0 && <div className="ds-table-wrap"><table className="ds-table mv-table"><thead><tr><th scope="col">Reference</th><th scope="col">What</th><th scope="col" className="num">Sent</th><th scope="col" className="num">Received</th><th scope="col">State</th><th scope="col" /></tr></thead>
        <tbody>{rows.map((t) => <TransferRow key={t.id} t={t} onChanged={after} />)}</tbody></table></div>}
    </section>
  </div>;
}

function TransferRow({ t, onChanged }: { t: Transfer; onChanged: () => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const [ask, dialog] = useAsk();
  const unit = t.kind === "BIRDS" ? "birds" : "kg";
  const returned = t.role === "SENDER" && t.otherSideReason === "REJECTED_RETURNED" && (t.unresolved ?? 0) > 0;
  async function act(body: unknown) {
    setBusy(true); setErr("");
    try { await send("/api/farm-transfers", "PATCH", body); onChanged(); } catch (e) { setErr(e instanceof Error ? e.message : "That did not save."); } finally { setBusy(false); }
  }
  return <tr>
    <th scope="row"><strong className="mv-ref">{t.reference}</strong><span>{new Date(t.date).toLocaleDateString()}</span></th>
    <td><span>{t.role === "SENDER" ? "Sent to" : "Received from"} {t.counterpartName ?? (t.external ? "outside Flockence" : "another farm")}</span><span className="muted">{t.kind === "BIRDS" ? "Live birds" : t.feedType ?? "Feed"}</span></td>
    <td className="num">{t.quantity} {unit}</td>
    <td className="num">{t.receivedQuantity == null ? "—" : `${t.receivedQuantity} ${unit}`}{t.deadOnArrival ? <span className="mv-short">{t.deadOnArrival} died on the way (dead on arrival)</span> : null}{t.unresolved ? <span className="mv-short">{t.unresolved} short{t.otherSideReason || t.discrepancyReason ? ` · ${DISCREPANCY.find(([v]) => v === (t.otherSideReason ?? t.discrepancyReason))?.[1] ?? ""}` : ""}</span> : null}</td>
    <td><span className={"ds-chip " + (t.state === "RECEIVED" ? "ok" : t.state === "CANCELLED" ? "plain" : t.state === "PARTIAL" || t.state === "REJECTED" ? "warn" : "")}>{STATE_LABEL[t.state] ?? t.state}</span></td>
    <td className="mv-actions">
      {dialog}
      {t.role === "SENDER" && t.state === "IN_TRANSIT" && <button type="button" className="button" disabled={busy} onClick={async () => { const reason = await ask({ title: `Cancel transfer ${t.reference}?`, detail: "The birds or feed come back to this farm. The other farm can no longer receive it.", label: "Why is it being cancelled?", confirm: "Cancel transfer", danger: true }); if (reason) void act({ action: "cancel", reference: t.reference, reason }); }}>Cancel</button>}
      {returned && <button type="button" className="button" disabled={busy} onClick={async () => { const n = await ask({ title: "Refused birds back on the farm", detail: `The other farm sent back ${t.unresolved} refused bird(s).`, label: "How many are back?", kind: "number", initial: String(t.unresolved), min: 1, max: t.unresolved ?? 1, confirm: "Add them to the flock" }); if (n) void act({ action: "confirm-return", reference: t.reference, quantity: Number(n), date: new Date().toISOString() }); }}>Birds are back</button>}
      {err && <span className="dialog-error">{err}</span>}
    </td>
  </tr>;
}

function FeedAmount({ value, onChange }: { value: { qty: string; unit: string; bag: string }; onChange: (v: { qty: string; unit: string; bag: string }) => void }) {
  return <div className="mv-amount">
    <input aria-label="Amount" type="number" min="0" step="0.001" value={value.qty} onChange={(e) => onChange({ ...value, qty: e.target.value })} required />
    <select aria-label="Unit" value={value.unit} onChange={(e) => onChange({ ...value, unit: e.target.value })}><option value="KG">kg</option><option value="LB">lb</option><option value="BAG">bags</option></select>
    {value.unit === "BAG" && <input aria-label="Kg per bag" type="number" min="0.1" step="0.01" placeholder="kg per bag" value={value.bag} onChange={(e) => onChange({ ...value, bag: e.target.value })} required />}
  </div>;
}
const unitOf = (a: { unit: string; bag: string }) => (a.unit === "BAG" ? `BAG:${Number(a.bag)}` : a.unit);

function SendTransfer({ batches, onSaved }: { batches: Batch[]; onSaved: () => void }) {
  const [kind, setKind] = useState<"BIRDS" | "FEED">("BIRDS");
  const [external, setExternal] = useState(false);
  const [form, setForm] = useState({ date: today(), batchId: "", birds: "", feedType: "", to: "", notes: "" });
  const [amount, setAmount] = useState({ qty: "", unit: "KG", bag: "" });
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [reference, setReference] = useState("");
  const [submission, setSubmission] = useState(() => crypto.randomUUID());

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setReference("");
    try {
      const d = await send<{ transfer: { reference: string } }>("/api/farm-transfers", "POST", {
        kind, date: new Date(form.date).toISOString(), external, counterpartName: form.to || null, notes: form.notes || null, submissionId: submission,
        ...(kind === "BIRDS" ? { batchId: form.batchId, quantity: Number(form.birds) } : { feedType: form.feedType, quantity: Number(amount.qty), unit: unitOf(amount) }),
      });
      setReference(d.transfer.reference); setSubmission(crypto.randomUUID());
      setForm((f) => ({ ...f, birds: "", notes: "" })); setAmount((a) => ({ ...a, qty: "" })); onSaved();
    } catch (error) { setErr(error instanceof Error ? error.message : "That did not save."); } finally { setBusy(false); }
  }

  return <section className="card mv-card">
    <div className="section-head"><div><h3>Send</h3><p>The birds or feed leave this farm now. Give the reference to the other farm so they can receive it.</p></div></div>
    <form className="form" onSubmit={submit}>
      <fieldset className="sale-kind">
        <legend>What is going?</legend>
        <label className={kind === "BIRDS" ? "is-on" : ""}><input type="radio" name="send-kind" checked={kind === "BIRDS"} onChange={() => setKind("BIRDS")} /><span><strong>Live birds</strong><small>From one of your flocks.</small></span></label>
        <label className={kind === "FEED" ? "is-on" : ""}><input type="radio" name="send-kind" checked={kind === "FEED"} onChange={() => setKind("FEED")} /><span><strong>Feed</strong><small>From your feed store.</small></span></label>
      </fieldset>
      <div className="mv-row">
        <label>Date<input type="date" value={form.date} max={today()} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></label>
        {kind === "BIRDS" ? <>
          <label>From flock<select value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} required><option value="">Choose a flock</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label>Birds<input type="number" min="1" step="1" value={form.birds} onChange={(e) => setForm({ ...form, birds: e.target.value })} required /></label>
        </> : <>
          <label>Feed<input value={form.feedType} onChange={(e) => setForm({ ...form, feedType: e.target.value })} placeholder="For example: Grower" required maxLength={120} /></label>
          <label>Amount<FeedAmount value={amount} onChange={setAmount} /></label>
        </>}
      </div>
      <label className="check-line"><input type="checkbox" checked={external} onChange={(e) => setExternal(e.target.checked)} /> The other party is not on Flockence</label>
      <label>{external ? "Who received it" : "Other farm (for your records)"}<input value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} maxLength={120} required={external} /></label>
      {err && <p className="dialog-error" role="alert">{err}</p>}
      {reference && <div className="mv-reference" role="status"><span>{external ? "Recorded. Reference" : "Give this reference to the other farm"}</span><strong>{reference}</strong><button type="button" className="button" onClick={() => navigator.clipboard?.writeText(reference)}>Copy</button></div>}
      <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Send"}</button>
    </form>
  </section>;
}

function ReceiveTransfer({ batches, onSaved }: { batches: Batch[]; onSaved: () => void }) {
  const [form, setForm] = useState({ reference: "", date: today(), received: "", reason: "", batchId: "", feedType: "" });
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setMsg("");
    try {
      const d = await send<{ transfer: { status: string; quantity: string | number; unit: string } }>("/api/farm-transfers", "PATCH", {
        action: "receive", reference: form.reference.trim().toUpperCase(), date: new Date(form.date).toISOString(), receivedQuantity: Number(form.received),
        reason: form.reason || null, batchId: form.batchId || undefined, feedType: form.feedType || undefined,
      });
      setMsg(`Received: ${STATE_LABEL[d.transfer.status] ?? d.transfer.status}. ${form.received} of ${Number(d.transfer.quantity)} ${d.transfer.unit}.`);
      setForm((f) => ({ ...f, reference: "", received: "", reason: "" })); onSaved();
    } catch (error) { setErr(error instanceof Error ? error.message : "That did not save."); } finally { setBusy(false); }
  }
  return <section className="card mv-card">
    <div className="section-head"><div><h3>Receive</h3><p>Enter the reference the other farm gave you and what actually arrived.</p></div></div>
    <form className="form" onSubmit={submit}>
      <div className="mv-row">
        <label>Reference<input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="TR-ABCD-EFGH" autoCapitalize="characters" spellCheck={false} required maxLength={20} /></label>
        <label>Date<input type="date" value={form.date} max={today()} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></label>
        <label>Number received (birds or kg)<input type="number" min="0" step="0.001" value={form.received} onChange={(e) => setForm({ ...form, received: e.target.value })} required /></label>
        <label>If fewer arrived, why?<select value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}><option value="">Everything arrived</option>{DISCREPANCY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label>Birds join flock<select value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })}><option value="">Not birds (feed)</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        {!form.batchId && <label>Feed name here (optional)<input value={form.feedType} onChange={(e) => setForm({ ...form, feedType: e.target.value })} maxLength={120} placeholder="Same as the sender's" /></label>}
      </div>
      {err && <p className="dialog-error" role="alert">{err}</p>}
      {msg && <p className="notice" role="status">{msg}</p>}
      <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Receive"}</button>
    </form>
  </section>;
}

// ---- Feed counts -----------------------------------------------------------------------------------------------------

function FeedPanel() {
  const [feeds, setFeeds] = useState<Feed[] | null>(null);
  const [form, setForm] = useState({ feedType: "", countedAt: nowLocal(), reason: "" });
  const [amount, setAmount] = useState({ qty: "", unit: "KG", bag: "" });
  const [needReason, setNeedReason] = useState("");
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const load = useCallback(() => send<{ feeds: Feed[] }>("/api/feed-stock", "GET").then((d) => setFeeds(d.feeds)).catch((e) => setErr(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setMsg("");
    try {
      const d = await send<{ reconciliation: { status: string; bookKg: number | null; varianceKg: number | null } }>("/api/feed-stock", "POST", {
        feedType: form.feedType, quantity: Number(amount.qty), unit: unitOf(amount), countedAt: new Date(form.countedAt).toISOString(), reason: form.reason || null,
      });
      setMsg(d.reconciliation.status === "RECONCILED" ? `Saved. The books said ${d.reconciliation.bookKg} kg; the difference is ${d.reconciliation.varianceKg} kg.` : "Saved. This is the first count of this feed, so the next count will be checked against it.");
      setNeedReason(""); setForm((f) => ({ ...f, reason: "" })); setAmount((a) => ({ ...a, qty: "" })); void load();
    } catch (error) {
      const text = error instanceof Error ? error.message : "That did not save.";
      if (/differ/.test(text)) setNeedReason(text); else setErr(text);
    } finally { setBusy(false); }
  }

  return <div className="mv-grid">
    <section className="card mv-card">
      <div className="section-head"><div><h3>Count the feed in the store</h3><p>Weigh or count what is really there. Flockence checks it against what was bought, put out and moved since the last count.</p></div></div>
      <form className="form" onSubmit={submit}>
        <div className="mv-row">
          <label>Feed<input value={form.feedType} onChange={(e) => setForm({ ...form, feedType: e.target.value })} placeholder="For example: Grower" required maxLength={120} /></label>
          <label>Counted<FeedAmount value={amount} onChange={setAmount} /></label>
          <label>When<input type="datetime-local" value={form.countedAt} onChange={(e) => setForm({ ...form, countedAt: e.target.value })} required /></label>
        </div>
        {needReason && <><p className="notice" role="status">{needReason}</p><label>Why do they differ?<input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} maxLength={300} placeholder="For example: two bags got wet and were thrown out" required autoFocus /></label></>}
        {err && <p className="dialog-error" role="alert">{err}</p>}
        {msg && <p className="notice" role="status">{msg}</p>}
        <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Save count"}</button>
      </form>
    </section>
    <section className="card mv-wide">
      <div className="section-head"><div><h3>Store check</h3><p>From one count to the next. Spillage and leftovers happen in the feeders, so they do not change the store. Without an earlier count a period is not checked, never zero.</p></div></div>
      {feeds && feeds.length === 0 && <p className="muted">No counts yet. The first count starts the check.</p>}
      {feeds?.map((f) => <div key={f.feedType} className="mv-feed">
        <h4>{f.feedType}</h4>
        <div className="ds-table-wrap"><table className="ds-table"><thead><tr><th scope="col">Count</th><th scope="col" className="num">Counted</th><th scope="col" className="num">Books said</th><th scope="col" className="num">Difference</th><th scope="col">Note</th></tr></thead>
          <tbody>{f.periods.map((p, i) => <tr key={i}>
            <th scope="row">{p.countedAt ? formatDateTime(p.countedAt) : "Since the last count"}</th>
            <td className="num">{p.countedKg == null ? "—" : `${p.countedKg} kg`}</td>
            <td className="num">{p.bookKg == null ? "Not checked" : `${p.bookKg} kg`}</td>
            <td className={"num" + (p.varianceKg != null && Math.abs(p.varianceKg) > 0.5 ? " mv-off" : "")}>{p.varianceKg == null ? "—" : `${p.varianceKg > 0 ? "+" : ""}${p.varianceKg} kg`}</td>
            <td>{p.status === "NOT_RECONCILED" ? <span className="muted">{p.countedAt ? "First count" : "Waiting for the next count"}</span> : p.reason ?? ""}</td>
          </tr>)}</tbody></table></div>
      </div>)}
    </section>
  </div>;
}
