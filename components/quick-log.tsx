"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/components/auth-gate";
import { saleableFromProposal } from "@/lib/quick-log-rules.mjs";

/**
 * Quick log (Flockence 2.0): say or type what happened, check the proposals, save each one. Proposals come from
 * /api/quick-log, which never writes. Save posts to the same route as the manual form, so every check still applies.
 * Voice uses the browser's own speech recognition; nothing is recorded or uploaded except the transcribed text.
 */
type Flock = { id: string; name: string; productionType: string | null; house: string | null };
type Feed = { id: string; label: string; bagKg: number | null };
type Entry = Record<string, unknown> & { type: "MORTALITY" | "EGGS" | "FEED" | "WEIGHT" | "EXPENSE"; date: string; flockId?: string | null; missing: string[]; source: "rules" | "ai"; text: string };
type Card = { key: string; entry: Entry; state: "open" | "saving" | "saved" | "skipped"; error: string; submissionId: string };
type Reply = { entries: Entry[]; unparsed: string[]; notes: string[]; aiAvailable: boolean; flocks: Flock[]; feeds: Feed[]; role: string };

type SpeechResultEvent = { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> };
type Recognition = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: SpeechResultEvent) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
type RecognitionCtor = new () => Recognition;

const TITLES: Record<Entry["type"], string> = { MORTALITY: "Bird losses", EGGS: "Egg collection", FEED: "Feed put out", WEIGHT: "Weight sample", EXPENSE: "Expense" };
const localToday = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
const num = (v: unknown) => (v === "" || v == null ? null : Number(v));
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random());

async function post(url: string, body: object) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof d?.error === "string" ? d.error : "Flockence could not save this record.");
  return d;
}

/** Saves one checked proposal through the authoritative route for that record. */
async function saveEntry(e: Entry, submissionId: string) {
  const notes = "Quick log" + (e.source === "ai" ? " (AI reading, checked)" : "") + ": " + e.text.slice(0, 200);
  switch (e.type) {
    case "MORTALITY":
      return post("/api/mortality", { batchId: e.flockId, date: e.date, quantity: num(e.quantity), kind: e.kind, reason: e.reason || null, notes, submissionId });
    case "FEED":
      return post("/api/feed-usage", { batchId: e.flockId, date: e.date, amount: num(e.amount), unit: e.unit, feedProductId: e.feedProductId || null, notes, submissionId });
    case "WEIGHT":
      return post("/api/weights", { batchId: e.flockId, date: e.date, quantity: num(e.quantity), avgWeightKg: num(e.avgWeightKg), scope: "SAMPLE", liveOrDressed: "LIVE" });
    case "EXPENSE":
      return post("/api/expenses", { date: e.date, category: e.category, description: e.description, amountMinor: Math.round(Number(e.amount) * 100) });
    case "EGGS": {
      // Live hens come from the flock ledger for that date, the same source the egg form uses; never typed twice.
      const r = await fetch("/api/flock-ledger?" + new URLSearchParams({ batchId: String(e.flockId), date: e.date }), { cache: "no-store" });
      const d = await r.json().catch(() => null);
      if (!d?.ok || !Number.isSafeInteger(d.live)) throw new Error("Flockence could not read how many hens are in this flock on that date.");
      const saleable = saleableFromProposal({ totalEggs: num(e.totalEggs), brokenEggs: num(e.brokenEggs) ?? 0, crackedEggs: num(e.crackedEggs) ?? 0, dirtyEggs: num(e.dirtyEggs) ?? 0, floorEggs: num(e.floorEggs) ?? 0, rejectedEggs: num(e.rejectedEggs) ?? 0 });
      if (saleable == null) throw new Error("The damaged eggs add up to more than the eggs collected.");
      return post("/api/egg-collections", {
        batchId: e.flockId, date: e.date, liveHens: d.live, totalEggs: num(e.totalEggs), saleableEggs: saleable,
        dirtyEggs: num(e.dirtyEggs) ?? 0, crackedEggs: num(e.crackedEggs) ?? 0, floorEggs: num(e.floorEggs) ?? 0, rejectedEggs: num(e.rejectedEggs) ?? 0, brokenEggs: num(e.brokenEggs) ?? 0,
        householdEggs: 0, hatchingEggs: 0, averageEggWeightG: null, notes, grades: [{ grade: "UNGRADED", quantity: saleable }],
      });
    }
  }
}

/** What still has to be filled in before this card can be saved. Recomputed as the person edits. */
function stillMissing(e: Entry): string[] {
  const m: string[] = [];
  const pos = (v: unknown) => num(v) != null && Number(num(v)) > 0;
  if (e.type !== "EXPENSE" && !e.flockId) m.push("flock");
  if (e.type === "MORTALITY" && !pos(e.quantity)) m.push("number of birds");
  if (e.type === "EGGS" && !pos(e.totalEggs)) m.push("total eggs collected");
  if (e.type === "FEED" && !pos(e.amount)) m.push("amount");
  if (e.type === "WEIGHT" && !pos(e.quantity)) m.push("birds weighed");
  if (e.type === "WEIGHT" && !pos(e.avgWeightKg)) m.push("average weight");
  if (e.type === "EXPENSE" && !pos(e.amount)) m.push("amount");
  if (e.type === "EXPENSE" && !String(e.description ?? "").trim()) m.push("what it was for");
  return m;
}

function NumberField({ label, value, onChange, step = "1" }: { label: string; value: unknown; onChange: (v: string) => void; step?: string }) {
  return <label>{label}<input type="number" inputMode="decimal" min="0" step={step} value={value == null ? "" : String(value)} onChange={(ev) => onChange(ev.target.value)} /></label>;
}

function ProposalCard({ card, flocks, feeds, canExpense, onChange, onSave, onSkip }: { card: Card; flocks: Flock[]; feeds: Feed[]; canExpense: boolean; onChange: (e: Entry) => void; onSave: () => void; onSkip: () => void }) {
  const e = card.entry;
  const set = (k: string) => (v: unknown) => onChange({ ...e, [k]: v });
  const locked = card.state !== "open";
  const missing = stillMissing(e);
  const flockChoices = flocks.filter((f) => e.type !== "EGGS" || f.productionType === "LAYER");
  const blocked = e.type === "EXPENSE" && !canExpense;
  return <section className={`quicklog-card quicklog-${card.state}`} aria-label={TITLES[e.type]}>
    <header><strong>{TITLES[e.type]}</strong><span className="badge">{e.source === "ai" ? "AI reading" : "Read from note"}</span></header>
    <p className="quicklog-quote">“{e.text}”</p>
    <fieldset disabled={locked} className="quicklog-fields">
      <label>Date<input type="date" value={e.date} max={localToday()} onChange={(ev) => set("date")(ev.target.value)} /></label>
      {e.type !== "EXPENSE" && <label>Flock<select value={String(e.flockId ?? "")} onChange={(ev) => set("flockId")(ev.target.value || null)}><option value="">Choose a flock</option>{flockChoices.map((f) => <option key={f.id} value={f.id}>{f.name}{f.house ? " · " + f.house : ""}</option>)}</select></label>}
      {e.type === "MORTALITY" && <>
        <label>What happened<select value={String(e.kind)} onChange={(ev) => set("kind")(ev.target.value)}><option value="DIED">Died</option><option value="CULLED">Culled</option><option value="MISSING">Missing</option></select></label>
        <NumberField label="Birds" value={e.quantity} onChange={set("quantity")} />
        <label>Reason<input value={String(e.reason ?? "")} onChange={(ev) => set("reason")(ev.target.value)} placeholder="Optional" /></label>
      </>}
      {e.type === "EGGS" && <>
        <NumberField label="Total collected" value={e.totalEggs} onChange={set("totalEggs")} />
        <NumberField label="Broken" value={e.brokenEggs} onChange={set("brokenEggs")} />
        <NumberField label="Cracked" value={e.crackedEggs} onChange={set("crackedEggs")} />
        <NumberField label="Dirty" value={e.dirtyEggs} onChange={set("dirtyEggs")} />
        <NumberField label="Floor" value={e.floorEggs} onChange={set("floorEggs")} />
        <p className="quicklog-hint">Saleable eggs: {saleableFromProposal({ totalEggs: num(e.totalEggs), brokenEggs: num(e.brokenEggs) ?? 0, crackedEggs: num(e.crackedEggs) ?? 0, dirtyEggs: num(e.dirtyEggs) ?? 0, floorEggs: num(e.floorEggs) ?? 0, rejectedEggs: num(e.rejectedEggs) ?? 0 }) ?? "check the numbers"}, saved as ungraded. Hens come from the flock record.</p>
      </>}
      {e.type === "FEED" && <>
        <NumberField label="Amount" value={e.amount} onChange={set("amount")} step="any" />
        <label>Unit<select value={String(e.unit)} onChange={(ev) => set("unit")(ev.target.value)}><option value="KG">kg</option><option value="BAG">bags</option><option value="G">g</option><option value="LB">lb</option></select></label>
        <label>Feed<select value={String(e.feedProductId ?? "")} onChange={(ev) => set("feedProductId")(ev.target.value || null)}><option value="">Not named</option>{feeds.map((f) => <option key={f.id} value={f.id}>{f.label}{f.bagKg ? ` (${f.bagKg} kg bag)` : ""}</option>)}</select></label>
      </>}
      {e.type === "WEIGHT" && <>
        <NumberField label="Birds weighed" value={e.quantity} onChange={set("quantity")} />
        <NumberField label="Average kg" value={e.avgWeightKg} onChange={set("avgWeightKg")} step="any" />
      </>}
      {e.type === "EXPENSE" && <>
        <NumberField label="Amount" value={e.amount} onChange={set("amount")} step="any" />
        <label>For<input value={String(e.description ?? "")} onChange={(ev) => set("description")(ev.target.value)} /></label>
        <label>Category<input value={String(e.category ?? "")} onChange={(ev) => set("category")(ev.target.value)} /></label>
      </>}
    </fieldset>
    {card.state === "open" && missing.length > 0 && <p className="quicklog-missing">Still needed: {missing.join(", ")}.</p>}
    {blocked && <p className="quicklog-missing">Expenses are recorded by the owner or a supervisor.</p>}
    {card.error && <p className="quicklog-error" role="alert">{card.error}</p>}
    {card.state === "saved" && <p className="quicklog-saved" role="status">Saved.</p>}
    {card.state === "skipped" && <p className="quicklog-hint">Skipped. Nothing was saved.</p>}
    {(card.state === "open" || card.state === "saving") && <div className="ds-actions">
      <button type="button" className="button button-primary" disabled={card.state === "saving" || missing.length > 0 || blocked} onClick={onSave}>{card.state === "saving" ? "Saving…" : "Save"}</button>
      <button type="button" className="button" disabled={card.state === "saving"} onClick={onSkip}>Skip</button>
    </div>}
  </section>;
}

export function QuickLog() {
  const session = useSession();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState<Reply | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [useAi, setUseAi] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);

  const close = useCallback(() => { recognition.current?.stop(); setOpen(false); trigger.current?.focus(); }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => { if (ev.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);
  useEffect(() => () => recognition.current?.stop(), []);

  if (!session || session.role === "READ_ONLY") return null;
  const canExpense = session.role === "OWNER" || session.role === "MANAGER";

  function listen() {
    if (listening) { recognition.current?.stop(); return; }
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (ev) => {
      let said = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) said += ev.results[i][0].transcript;
      if (said.trim()) setText((t) => (t.trim() ? t.trim() + ". " : "") + said.trim());
    };
    r.onerror = (ev) => setError(ev.error === "not-allowed" ? "Microphone access was refused. Allow it in the browser, or type the note." : "Voice input stopped. You can type the note instead.");
    r.onend = () => setListening(false);
    recognition.current = r;
    setError("");
    r.start();
    setListening(true);
  }

  async function read() {
    recognition.current?.stop();
    setBusy(true); setError("");
    try {
      const d = await post("/api/quick-log", { text, today: localToday(), useAi }) as Reply;
      setReply(d);
      setCards(d.entries.map((entry, i) => ({ key: `${Date.now()}-${i}`, entry, state: "open", error: "", submissionId: newId() })));
    } catch (err) { setError(err instanceof Error ? err.message : "Flockence could not read the note."); }
    finally { setBusy(false); }
  }

  const update = (key: string, patch: Partial<Card>) => setCards((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  async function save(card: Card) {
    update(card.key, { state: "saving", error: "" });
    try { await saveEntry(card.entry, card.submissionId); update(card.key, { state: "saved" }); }
    catch (err) { update(card.key, { state: "open", error: err instanceof Error ? err.message : "Could not save." }); }
  }
  function reset() { setText(""); setReply(null); setCards([]); setError(""); }

  const pending = cards.filter((c) => c.state === "open").length;
  return <>
    <button ref={trigger} type="button" className="quicklog-fab" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Quick log: say or type what happened">
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><rect x="5.5" y="1.75" width="5" height="8" rx="2.5" /><path d="M3 7.5a5 5 0 0 0 10 0M8 12.5v2" /></svg>
      <span>Quick log</span>
    </button>
    {open && <div className="command-backdrop" role="presentation" onMouseDown={close}>
      <div className="quicklog-panel" role="dialog" aria-modal="true" aria-labelledby="quicklog-title" onMouseDown={(ev) => ev.stopPropagation()}>
        <div className="section-head"><div><h2 id="quicklog-title">Quick log</h2><p className="muted">Say or type what happened. Flockence suggests the records; nothing is saved until you check each one and press Save.</p></div><button type="button" className="icon-button" aria-label="Close quick log" onClick={close}>✕</button></div>
        <label className="quicklog-note">What happened?
          <textarea autoFocus rows={3} maxLength={2000} value={text} onChange={(ev) => setText(ev.target.value)} placeholder="3 died in Broilers Dec from heat. Collected 950 eggs, 30 broken. Fed 4 bags layer mash to Hens A." />
        </label>
        <div className="ds-actions">
          {speechSupported && <button type="button" className={`button${listening ? " quicklog-listening" : ""}`} onClick={listen} aria-pressed={listening}>{listening ? "Stop listening" : "Speak"}</button>}
          <button type="button" className="button button-primary" disabled={busy || !text.trim()} onClick={() => void read()}>{busy ? "Reading…" : "Read note"}</button>
          {(reply || text) && <button type="button" className="button" onClick={reset}>Clear</button>}
          {reply?.aiAvailable && <label className="quicklog-ai"><input type="checkbox" checked={useAi} onChange={(ev) => setUseAi(ev.target.checked)} /> Let AI read what the rules miss</label>}
        </div>
        {error && <p className="quicklog-error" role="alert">{error}</p>}
        {reply && <div className="quicklog-results" aria-live="polite">
          {cards.length === 0 && <p className="ds-empty">No records found in that note. Try naming the flock and a number, for example “5 died in Hens A”.</p>}
          {cards.map((c) => <ProposalCard key={c.key} card={c} flocks={reply.flocks} feeds={reply.feeds} canExpense={canExpense}
            onChange={(entry) => update(c.key, { entry, error: "" })} onSave={() => void save(c)} onSkip={() => update(c.key, { state: "skipped" })} />)}
          {reply.unparsed.length > 0 && <div className="quicklog-unread"><strong>Not recorded from the note</strong><ul>{reply.unparsed.map((u, i) => <li key={i}>{u}</li>)}</ul></div>}
          {reply.notes.map((n, i) => <p key={i} className="quicklog-hint">{n}</p>)}
          {cards.length > 0 && pending === 0 && <p className="quicklog-saved" role="status">All done. Records saved here appear on their usual pages.</p>}
        </div>}
      </div>
    </div>}
  </>;
}
