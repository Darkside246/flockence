"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useSession } from "@/components/auth-gate";
import { CollapsibleSection } from "@/components/collapsible-section";
import type { LayerPlan, LayerPlanningSettings } from "@/lib/layer-planning.mjs";

type Data = { settings: LayerPlanningSettings; flocks: LayerPlan[]; today: string };

const date = (iso: string | null) => (iso ? new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Not known");
const STAGES: Record<string, string> = { CHICK: "Chick", GROWER: "Grower", PULLET: "Pullet", PRE_LAY: "Pre-lay", LAYING: "Laying", MOLT: "Molting", SPENT: "Spent", CLOSED: "Closed" };

/**
 * Layer flock planning (owner, 4 Dec 2026). Layers are kept about two years, so each flock is planned over its laying
 * life: age and stage, its weekly laying rate against its own best week, the planned end of lay and when to order the
 * replacements. Dates are planning estimates and are labelled as forecasts; the rate is from recorded collections only.
 */
export function LayerPlanning() {
  const session = useSession();
  const canEdit = session?.role === "OWNER" || session?.role === "MANAGER";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState<LayerPlanningSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const load = () => fetch("/api/planning/layers", { cache: "no-store" })
    .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "Could not load layer planning."); return d as Data; })
    .then((d) => { setData(d); setForm(d.settings); setError(""); })
    .catch((e) => setError(e instanceof Error ? e.message : "Could not load layer planning."));
  useEffect(() => { void load(); }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form || saving) return;
    setSaving(true); setNotice(null);
    try {
      const r = await fetch("/api/planning/layers", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not save the planning ages.");
      setNotice({ text: "Planning ages saved. The dates below use them." });
      await load();
    } catch (err) { setNotice({ text: err instanceof Error ? err.message : "Could not save.", error: true }); }
    finally { setSaving(false); }
  }

  return <section className="layer-planning" id="layer-lifecycle" aria-labelledby="layer-planning-title">
    <div className="ds-page-header"><div><h2 id="layer-planning-title">Layer flocks</h2>
      <p>Layers are kept for about two years. Each flock's age, stage, laying rate and replacement dates, from your flock and egg records.</p></div></div>
    {error && <div className="ds-error" role="alert"><strong>{error}</strong><button type="button" className="button" onClick={() => void load()}>Try again</button></div>}
    {!data && !error && <div className="ds-card ds-card-body ds-stack" aria-busy="true"><span className="ds-skeleton" /><span className="ds-skeleton" style={{ width: "60%" }} /></div>}
    {data && data.flocks.length === 0 && <div className="ds-empty"><strong>No layer flocks yet</strong><span>Add a layer flock on the Flocks page and its plan appears here.</span><Link className="button" href="/batches#new">Start a new flock</Link></div>}

    {data && data.flocks.map((f) => <article className="ds-card layer-plan" key={f.id} aria-labelledby={"lp-" + f.id}>
      <div className="ds-card-head"><div><h3 id={"lp-" + f.id}><Link href={`/layers/${f.id}`}>{f.name}</Link></h3>
        <p>{f.ageWeeks == null ? "Age not known" : `${f.ageWeeks} weeks old`}{f.ageBasis === "estimated" ? " · estimated from the age when bought" : f.ageBasis === "recorded" ? " · from the hatch date" : ""}</p></div>
        <div className="ds-actions">{f.recordedStage && <span className="ds-chip plain">Recorded: {STAGES[f.recordedStage] ?? f.recordedStage}</span>}{f.expectedStage && <span className="ds-chip info">By age: {f.expectedStage.label}</span>}</div>
      </div>
      <div className="ds-card-body ds-stack">
        {f.ageWeeks == null && <p className="ds-field-hint">Add the hatch date on the <Link href="/batches">Flocks page</Link> to see this flock's stage and replacement dates.</p>}
        {f.flags.length > 0 && <ul className="layer-plan-flags">{f.flags.map((x) => <li key={x.key} className={x.key === "records" ? "ds-chip info" : "ds-chip warn"}>{x.text}</li>)}</ul>}

        <dl className="ds-data">
          <div><dt>Laying rate, last week</dt><dd>{f.latestRate == null ? "Not recorded" : `${f.latestRate}%`}</dd></div>
          <div><dt>Best week (last 12)</dt><dd>{f.bestRate == null ? "Not recorded" : `${f.bestRate}%`}</dd></div>
          <div><dt>Planned end of lay <span className="ds-chip plain">Forecast</span></dt><dd>{date(f.endOfLay)}{f.weeksToEndOfLay != null && f.weeksToEndOfLay > 0 ? ` · ${f.weeksToEndOfLay} weeks` : ""}</dd></div>
          <div><dt>Order replacement chicks by <span className="ds-chip plain">Forecast</span></dt><dd>{date(f.orderChicksBy)}</dd></div>
          <div><dt>Or ready-to-lay pullets by <span className="ds-chip plain">Forecast</span></dt><dd>{date(f.orderPulletsBy)}</dd></div>
        </dl>

        <figure className="layer-weeks">
          <figcaption>Laying rate by week (hen-day %), last 12 weeks. Grey: no collection recorded that week.</figcaption>
          <ol>{f.weekly.map((w) => <li key={w.weekEnding} title={`Week ending ${date(w.weekEnding)}: ${w.rate == null ? "not recorded" : w.rate + "% from " + w.eggs.toLocaleString() + " eggs over " + w.days + " day(s)" + (w.daysLeftOut ? `; ${w.daysLeftOut} day(s) with no hen count left out` : "")}`}>
            <span className="layer-week-bar" data-empty={w.rate == null || undefined} style={{ height: `${w.rate == null ? 100 : Math.max(2, Math.min(100, w.rate))}%` }} />
            <span className="sr-only">Week ending {date(w.weekEnding)}: {w.rate == null ? "not recorded" : `${w.rate}%`}</span>
          </li>)}</ol>
        </figure>
      </div>
    </article>)}

    {data && <CollapsibleSection storageKey={`flockence.planning.layer-settings.${session?.id ?? "me"}`} defaultOpen={false} level={3} heading="Planning ages" hint={`End of lay at ${data.settings.endOfLayWeeks} weeks, point of lay at ${data.settings.pointOfLayWeeks} weeks, ${data.settings.orderLeadWeeks} weeks to get chicks`}>
      <div className="ds-card ds-card-body">
        <p className="ds-field-hint">These are your farm's planning ages, not a breed standard. Set them to how you run your flocks; every date above uses them.</p>
        {canEdit && form ? <form onSubmit={save}>
          <fieldset disabled={saving} className="ds-form-grid">
            <label className="ds-field">End of lay (weeks of age)<input type="number" min={40} max={160} required value={form.endOfLayWeeks} onChange={(e) => setForm({ ...form, endOfLayWeeks: Number(e.target.value) })} /><span className="ds-field-hint">About two years is 100 weeks.</span></label>
            <label className="ds-field">Point of lay (weeks of age)<input type="number" min={14} max={26} required value={form.pointOfLayWeeks} onChange={(e) => setForm({ ...form, pointOfLayWeeks: Number(e.target.value) })} /><span className="ds-field-hint">When pullets start laying.</span></label>
            <label className="ds-field">Weeks to get chicks<input type="number" min={0} max={26} required value={form.orderLeadWeeks} onChange={(e) => setForm({ ...form, orderLeadWeeks: Number(e.target.value) })} /><span className="ds-field-hint">From ordering to delivery.</span></label>
          </fieldset>
          {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "ds-field-error" : "ds-field-hint"}>{notice.text}</p>}
          <div className="ds-form-actions"><button type="submit" className="button button-primary" disabled={saving}>{saving ? "Saving…" : "Save planning ages"}</button></div>
        </form> : <p className="ds-field-hint">The farm owner or a supervisor can change these.</p>}
      </div>
    </CollapsibleSection>}
  </section>;
}
