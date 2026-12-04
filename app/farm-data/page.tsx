"use client";

import { useEffect, useState } from "react";
import { Nav } from "@/components/nav";
import { RestrictedAccess } from "@/components/page-states";
import { IntelligenceNav } from "@/components/intelligence-operations";
import { useSession } from "@/components/auth-gate";
import { DataTable, EmptyState, ErrorState } from "@/components/ds";
import { formatNumber } from "@/lib/ds-format.mjs";
import "./farm-data.css";

type Issue = { area: string; severity: "CHECK" | "FIX"; title: string; detail: string; href?: string; impact?: string | null; records?: string[] };
const AREA: Record<string, string> = { FLOCK: "Bird numbers", FEED: "Feed", DUPLICATE: "Possible double entry", MOVEMENT: "Transfers", WEIGHT: "Weighing", EGGS: "Egg collection", DAILY_CHECK: "Daily checks", SENSOR: "Thermometers" };
type Limits = { duplicateWindowMinutes: number; maxBroilerLiveKg: number; weightDropShare: number; weightDropWithinDays: number; weighingGapDays: number; eggGapLookbackDays: number; sensorStaleHours: number; transferOpenDays: number };
type Quality = {
  checkedAt: string; flocks: { active: number; balanced: number }; dailyChecks: { expectedDays: number; recordedDays: number; percent: number | null };
  feedStoresCounted: number; issues: Issue[]; version?: string; limits?: Limits; provenance: Array<{ records: string; provenance: string; count: number }>;
  sharing: { activeConsents: number; explanation: string; rules: { minFarms: number; dominanceShare: number; publicationDelayDays: number; methodologyVersion: string } };
};
type Census = {
  preparedAt: string; holding: { name: string | null; country: string | null; parish: string | null; community: string | null; operation: string | null };
  poultry: { rows: Array<{ type: string; band: string; sex: string; birds: number; flocks: string[] }>; totalBirds: number; ageFromStartDate: string[] };
  housing: { pens: Array<{ name: string; areaM2: number | null; capacity: number | null; status: string | null }>; totalCapacity: number | null; totalAreaM2: number | null; housesNamed: string[] };
  labour: { teamByRole: Array<{ role: string; people: number }> }; notRecorded: string[];
};
type Programme = { id: string; code: string; name: string; purpose: string; partner: { name: string; kind: string }; datasets: string[]; policyVersion: string; policyText: string; rules: { minFarms: number; dominanceShare: number; publicationDelayDays: number }; consent: { id: string; datasets: string[]; grantedAt: string; expiresAt: string | null } | null };
type Sharing = { externalSharing: boolean; datasets: Record<string, string>; programmes: Programme[]; history: Array<{ id: string; programmeId: string; datasets: string[]; grantedAt: string; withdrawnAt: string | null; expiresAt: string | null; policyVersion: string }>; received: Array<{ id: string; programmeId: string; dataset: string; action: string; figures: number; suppressed: number; at: string }> };

const PROVENANCE: Record<string, string> = { SELF_REPORTED: "Entered by the farm", DOCUMENT_ATTACHED: "With a document", PARTNER_MATCHED: "Matched by a partner", AI_PROPOSED_CONFIRMED: "Suggested by Oriya, confirmed", CALCULATED: "Calculated" };
const tabs = [["quality", "Data quality"], ["census", "Census summary"], ["sharing", "Data sharing"]] as const;
type Tab = typeof tabs[number][0];
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error || "Could not load.");
  return d as T;
}

/** The farm's own data: how complete it is, a census-ready summary, and (when switched on) what it shares. */
export default function FarmDataPage() {
  const session = useSession();
  const [tab, setTab] = useState<Tab>("quality");
  // The §47 sub-navigation links to #quality, #census and #sharing, so follow the hash on load and when it changes.
  useEffect(() => {
    const pick = () => { const h = window.location.hash.slice(1); if (tabs.some(([id]) => id === h)) setTab(h as Tab); };
    pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, []);
  // Owner, 4 Dec 2026: the §47 menu above is the one navigation here; its links open these panels by hash.
  const label = (id: Tab) => tabs.find(([t]) => t === id)?.[1];
  const allowed = session?.role === "OWNER" || session?.role === "MANAGER";

  return <div className="shell">
    <header className="topbar no-print"><div className="brand"><div><h1>Farm data</h1><p>How complete your records are, a summary ready for the census, and what your farm shares. Nothing leaves the farm unless you choose.</p></div></div></header>
    <Nav />
    <main id="main" tabIndex={-1} className="main">
      <IntelligenceNav />
      {!allowed ? <RestrictedAccess title="Owners and supervisors only">Data quality, the census summary and data sharing are for the farm owner and supervisors.</RestrictedAccess> : <>
        <div role="region" id="panel-quality" aria-label={label("quality")} hidden={tab !== "quality"}>{tab === "quality" && <QualityPanel />}</div>
        <div role="region" id="panel-census" aria-label={label("census")} hidden={tab !== "census"}>{tab === "census" && <CensusPanel />}</div>
        {session?.agridata && <div role="region" id="panel-sharing" aria-label={label("sharing")} hidden={tab !== "sharing"}>{tab === "sharing" && <SharingPanel owner={session.role === "OWNER"} />}</div>}
      </>}
    </main>
  </div>;
}

function QualityPanel() {
  const [q, setQ] = useState<Quality | null>(null), [err, setErr] = useState("");
  useEffect(() => { get<Quality>("/api/data-quality").then(setQ).catch((e) => setErr(e.message)); }, []);
  if (err) return <ErrorState title="Your records could not be checked">{err}</ErrorState>;
  if (!q) return <p className="muted" role="status">Checking your records…</p>;
  const fix = q.issues.filter((i) => i.severity === "FIX"), check = q.issues.filter((i) => i.severity === "CHECK");
  return <>
    <section className="fd-tiles">
      <div className="card fd-tile"><span>Flocks that add up</span><strong>{q.flocks.balanced} / {q.flocks.active}</strong><small>active flocks whose numbers balance</small></div>
      <div className="card fd-tile"><span>Daily checks, last 14 days</span><strong>{q.dailyChecks.percent == null ? "—" : `${q.dailyChecks.percent}%`}</strong><small>{q.dailyChecks.recordedDays} of {q.dailyChecks.expectedDays} flock-days</small></div>
      <div className="card fd-tile"><span>Feed stores counted</span><strong>{q.feedStoresCounted}</strong><small>feeds with a physical count</small></div>
      <div className="card fd-tile"><span>Things to look at</span><strong>{q.issues.length}</strong><small>{fix.length} to fix · {check.length} to check</small></div>
    </section>
    <section className="card fd-card">
      <div className="section-head"><div><h3>What to look at</h3><p>From your own records. Fixing these makes every report, and anything you ever share, right.</p></div></div>
      {q.issues.length === 0 ? <p className="fd-ok">Everything adds up. Nothing to fix.</p> : <ul className="fd-issues">{[...fix, ...check].map((i, n) => <li key={n} className={"fd-issue " + (i.severity === "FIX" ? "is-fix" : "")}>
        <span className="fd-sev">{i.severity === "FIX" ? "Fix" : "Check"}</span>
        <span className="fd-text"><span className="fd-area">{AREA[i.area] ?? i.area}</span><strong>{i.title}</strong><small>{i.detail}</small>
          {i.records?.length ? <small>Records: {i.records.join("; ")}</small> : null}
          {i.impact && <small className="fd-impact">Affects: {i.impact}</small>}</span>
        {i.href && <a className="button" href={i.href} aria-label={`Open: ${i.title}`}>Open</a>}
      </li>)}</ul>}
      {q.limits && <details className="fd-method"><summary>How these checks work</summary>
        <p>Nothing here changes a record. Put things right where they were entered; a cancelled record keeps the original, your reason and who cancelled it. These limits flag what is worth a look; they are not veterinary or legal thresholds.</p>
        <ul>
          <li>Possible double entry: the same flock, day, kind and amount saved again within {q.limits.duplicateWindowMinutes} minutes.</li>
          <li>Weighing: a broiler average above {q.limits.maxBroilerLiveKg} kg, a drop of more than {Math.round(q.limits.weightDropShare * 100)}% within {q.limits.weightDropWithinDays} days, or no weighing for {q.limits.weighingGapDays} days after the first week.</li>
          <li>Egg collection: laying flocks with no collection recorded on a day in the last {q.limits.eggGapLookbackDays} days.</li>
          <li>Thermometers: no reading for {q.limits.sensorStaleHours} hours.</li>
          <li>Transfers: sent and not received after {q.limits.transferOpenDays} days.</li>
        </ul>
        {q.version && <p className="muted">Checks version {q.version}.</p>}
      </details>}
    </section>
    <div className="fd-grid">
      <section className="card fd-card">
        <div className="section-head"><div><h3>Where your records came from</h3><p>Entered by the farm is the starting point. Nothing is marked as checked unless a document or partner confirms it.</p></div></div>
        <DataTable caption="Records by source" captionHidden rows={q.provenance} rowKey={(p, i) => p.records + p.provenance + i}
          empty={<EmptyState title="No records yet">Records appear here once the farm starts recording.</EmptyState>}
          columns={[
            { key: "records", header: "Records", rowHeader: true, cell: (p) => p.records },
            { key: "source", header: "Source", cell: (p) => PROVENANCE[p.provenance] ?? p.provenance },
            { key: "count", header: "Count", numeric: true, cell: (p) => formatNumber(p.count) },
          ]} />
      </section>
      <section className="card fd-card">
        <div className="section-head"><div><h3>If you shared</h3><p>{q.sharing.explanation}</p></div></div>
        <ul className="fd-rules">
          <li><strong>{q.sharing.rules.minFarms}+</strong><span>farms needed for any figure</span></li>
          <li><strong>{Math.round(q.sharing.rules.dominanceShare * 100)}%</strong><span>most one farm may make up</span></li>
          <li><strong>{q.sharing.rules.publicationDelayDays} days</strong><span>before a month can be published</span></li>
          <li><strong>{q.sharing.rules.methodologyVersion}</strong><span>method version on every figure</span></li>
        </ul>
      </section>
    </div>
  </>;
}

function CensusPanel() {
  const [c, setC] = useState<Census | null>(null), [err, setErr] = useState("");
  useEffect(() => { get<Census>("/api/census-summary").then(setC).catch((e) => setErr(e.message)); }, []);
  if (err) return <ErrorState title="The census summary could not be prepared">{err}</ErrorState>;
  if (!c) return <p className="muted" role="status">Preparing the summary…</p>;
  const nr = <span className="muted">Not recorded</span>;
  return <article className="card fd-census">
    <div className="section-head"><div><h3>Census of Agriculture: farm summary</h3><p>From your Flockence records on {date(c.preparedAt)}. Show it to the census enumerator; they ask the questions and fill the official form.</p></div><button type="button" className="button no-print" onClick={() => window.print()}>Print</button></div>
    <h4>1. The holding</h4>
    <dl className="fd-dl"><dt>Name</dt><dd>{c.holding.name ?? nr}</dd><dt>Country</dt><dd>{c.holding.country ?? nr}</dd><dt>Parish</dt><dd>{c.holding.parish ?? nr}</dd><dt>Community</dt><dd>{c.holding.community ?? nr}</dd><dt>Operation</dt><dd>{c.holding.operation ? c.holding.operation.toLowerCase() : nr}</dd></dl>
    <h4>2. Poultry on the holding today</h4>
    <DataTable caption="Poultry on the holding today" captionHidden rows={c.poultry.rows} rowKey={(r, i) => r.type + r.band + r.sex + i}
      empty={<EmptyState title="No live birds in active flocks" />}
      columns={[
        { key: "type", header: "Type", rowHeader: true, cell: (r) => r.type },
        { key: "age", header: "Age", cell: (r) => r.band },
        { key: "sex", header: "Sex", cell: (r) => r.sex },
        { key: "birds", header: "Birds", numeric: true, cell: (r) => formatNumber(r.birds) },
        { key: "flocks", header: "Flocks", cell: (r) => r.flocks.join(", ") },
      ]}
      footer={<tr className="fd-total"><th scope="row" colSpan={3}>Total</th><td className="num">{formatNumber(c.poultry.totalBirds)}</td><td /></tr>} />
    {c.poultry.ageFromStartDate.length > 0 && <p className="muted">Age worked out from the flock start date (no hatch date recorded): {c.poultry.ageFromStartDate.join(", ")}.</p>}
    <h4>3. Animal housing</h4>
    <DataTable caption="Animal housing" captionHidden rows={c.housing.pens} rowKey={(p) => p.name}
      empty={<EmptyState title="No pens recorded">Add your pens on the Housing page.</EmptyState>}
      columns={[
        { key: "pen", header: "Pen", rowHeader: true, cell: (p) => p.name },
        { key: "area", header: "Floor area", numeric: true, cell: (p) => p.areaM2 == null ? null : formatNumber(p.areaM2, { unit: "m²" }) },
        { key: "capacity", header: "Capacity", numeric: true, cell: (p) => p.capacity == null ? null : formatNumber(p.capacity, { unit: "birds" }) },
        { key: "status", header: "Status", cell: (p) => p.status ? p.status.toLowerCase() : null },
      ]}
      footer={<tr className="fd-total"><th scope="row">Total</th><td className="num">{c.housing.totalAreaM2 == null ? "—" : formatNumber(c.housing.totalAreaM2, { unit: "m²" })}</td><td className="num">{c.housing.totalCapacity == null ? "—" : formatNumber(c.housing.totalCapacity, { unit: "birds" })}</td><td /></tr>} />
    {c.housing.housesNamed.length > 0 && <p>Houses named on flocks: {c.housing.housesNamed.join(", ")}.</p>}
    <h4>4. People working</h4>
    {c.labour.teamByRole.length === 0 ? nr : <dl className="fd-dl">{c.labour.teamByRole.map((t) => <><dt key={t.role}>{t.role}</dt><dd key={t.role + "n"}>{t.people}</dd></>)}</dl>}
    <h4>Not recorded in Flockence</h4>
    <ul className="fd-missing">{c.notRecorded.map((n) => <li key={n}>{n}</li>)}</ul>
  </article>;
}

function SharingPanel({ owner }: { owner: boolean }) {
  const [s, setS] = useState<Sharing | null>(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [choice, setChoice] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState("");
  const load = () => get<Sharing>("/api/data-sharing").then((d) => { setS(d); setChoice(Object.fromEntries(d.programmes.map((p) => [p.id, p.consent?.datasets ?? []]))); }).catch((e) => setErr(e.message));
  useEffect(() => { void load(); }, []);
  async function act(method: string, body: unknown, done: string, id: string) {
    setBusy(id); setErr(""); setMsg("");
    try { const r = await fetch("/api/data-sharing", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "That did not save."); setMsg(done); await load(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That did not save."); } finally { setBusy(""); }
  }
  if (!s) return err ? <ErrorState title="Data sharing could not be loaded">{err}</ErrorState> : <p className="muted" role="status">Loading…</p>;
  const name = (id: string) => s.programmes.find((p) => p.id === id)?.name ?? "A programme";
  return <>
    <section className="card fd-card">
      <div className="section-head"><div><h3>Data Sharing Centre</h3><p>You decide what your farm shares, with whom, for what, and until when. You can stop at any time. Using Flockence never depends on sharing.</p></div></div>
      {!s.externalSharing || s.programmes.length === 0
        ? <div className="fd-closed"><strong>No sharing programme is open.</strong><span>Nothing from your farm is shared with anyone. When a programme opens, it will appear here with who receives the data, why, and the rules that protect your farm.</span></div>
        : s.programmes.map((p) => <article key={p.id} className="fd-programme">
          <header><div><h4>{p.name}</h4><p>{p.partner.name} · {p.purpose}</p></div><span className={"ds-chip " + (p.consent ? "ok" : "plain")}>{p.consent ? "Sharing" : "Not sharing"}</span></header>
          <fieldset disabled={!owner || Boolean(busy)}><legend>What you agree to share</legend>
            {p.datasets.map((d) => <label key={d} className="check-line"><input type="checkbox" checked={(choice[p.id] ?? []).includes(d)} onChange={(e) => setChoice((c) => ({ ...c, [p.id]: e.target.checked ? [...(c[p.id] ?? []), d] : (c[p.id] ?? []).filter((x) => x !== d) }))} /> <span><strong>{d.replace(/_/g, " ").toLowerCase()}</strong> <small className="muted">{s.datasets[d]}</small></span></label>)}
          </fieldset>
          <details><summary>The policy ({p.policyVersion}) and the rules</summary><p className="fd-policy">{p.policyText}</p><p className="muted">No figure from fewer than {p.rules.minFarms} farms, or where one farm is more than {Math.round(p.rules.dominanceShare * 100)}% of it; months are published {p.rules.publicationDelayDays} days after they end; figures are participants&apos; totals, never national.</p></details>
          {owner && <div className="row-actions">
            <button type="button" className="button button-primary" disabled={Boolean(busy) || !(choice[p.id] ?? []).length} onClick={() => void act("POST", { programmeId: p.id, datasets: choice[p.id] }, "Saved. Your choice is recorded with today's date.", p.id)}>{p.consent ? "Save changes" : "Agree and share"}</button>
            {p.consent && <button type="button" className="button" disabled={Boolean(busy)} onClick={() => void act("DELETE", { programmeId: p.id }, "Stopped. Nothing more is shared with this programme.", p.id)}>Stop sharing</button>}
          </div>}
        </article>)}
      {!owner && <p className="muted">Only the farm owner can change what the farm shares.</p>}
      {err && <p className="dialog-error" role="alert">{err}</p>}
      {msg && <p className="notice" role="status">{msg}</p>}
    </section>
    <div className="fd-grid">
      <section className="card fd-card"><div className="section-head"><div><h3>Your decisions</h3><p>Every choice is kept, with the date and the policy version.</p></div></div>
        {s.history.length === 0 ? <p className="muted">No decisions yet.</p> : <ul className="fd-history">{s.history.map((h) => <li key={h.id}><strong>{name(h.programmeId)}</strong><span>{h.datasets.join(", ").replace(/_/g, " ").toLowerCase()} · from {date(h.grantedAt)}{h.withdrawnAt ? ` to ${date(h.withdrawnAt)}` : h.expiresAt ? ` until ${date(h.expiresAt)}` : ""} · policy {h.policyVersion}</span></li>)}</ul>}
      </section>
      <section className="card fd-card"><div className="section-head"><div><h3>Who received what</h3><p>Every time a programme you agreed to received figures.</p></div></div>
        {s.received.length === 0 ? <p className="muted">Nothing has been received by anyone.</p> : <ul className="fd-history">{s.received.map((r) => <li key={r.id}><strong>{name(r.programmeId)}</strong><span>{r.dataset.replace(/_/g, " ").toLowerCase()} · {r.figures} figures published, {r.suppressed} hidden · {date(r.at)}</span></li>)}</ul>}
        <p className="muted"><a href="/api/export?type=farm">Download all your farm&apos;s data</a></p>
      </section>
    </div>
  </>;
}
