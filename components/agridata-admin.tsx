"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Partner = { id: string; name: string; kind: string; status: string; agreementRef: string | null };
type Programme = { id: string; code: string; name: string; status: string; datasets: string[]; policyVersion: string; partner: { name: string } };
type Overview = { externalSharing: boolean; partnerPortalHost: string | null; datasets: Record<string, string>; partners: Partner[]; programmes: Programme[] };
type Figure = { metric: string; unit: string; periodStart: string; periodEnd: string; published: boolean; value: number | null; reason: string | null; detail: string | null; contributingFarms: number; label: string; methodologyVersion: string };
type Preview = { scope: string; period: { start: string; end: string }; rules: { minFarms: number; dominanceShare: number; publicationDelayDays: number }; figures: Figure[] };

async function call<T>(method: string, body?: unknown, query = ""): Promise<T> {
  const r = await fetch("/api/platform/agridata" + query, { method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error || "That did not work.");
  return d as T;
}

/** Platform console: partner organisations, sharing programmes and a preview of what a programme would publish. */
export function AgridataAdmin() {
  const [o, setO] = useState<Overview | null>(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [partner, setPartner] = useState({ name: "", kind: "GOVERNMENT", agreementRef: "" });
  const [prog, setProg] = useState({ code: "", name: "", partnerOrganisationId: "", purpose: "", policyVersion: "v1", policyText: "", datasets: [] as string[] });
  const load = useCallback(() => call<Overview>("GET").then(setO).catch((e) => setErr(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  const run = async (work: () => Promise<unknown>, done: string) => { setErr(""); setMsg(""); try { await work(); setMsg(done); await load(); } catch (e) { setErr(e instanceof Error ? e.message : "That did not work."); } };

  if (err && !o) return <section className="section card"><h2>AgriData</h2><p className="muted">{err}</p></section>;
  if (!o) return null;
  return <section className="section card agri-admin">
    <div className="section-head"><div><h2>AgriData partners and programmes</h2><p>Nothing is shared from here. Programmes stay in draft until the legal review is done (AGRIDATA_EXTERNAL_SHARING) and a partner has a signed agreement.</p></div><span className={"ds-chip " + (o.externalSharing ? "warn" : "plain")}>{o.externalSharing ? "Sharing allowed" : "Sharing off"}</span></div>
    <p className="muted">Partner portal address: {o.partnerPortalHost ?? "not set (PARTNER_PORTAL_HOST)"}. There is no partner sign-in yet.</p>
    <div className="agri-admin-grid">
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); void run(() => call("POST", { type: "partner", ...partner, agreementRef: partner.agreementRef || null }), "Partner added (draft)."); }}>
        <h3>Add a partner</h3>
        <label>Organisation<input value={partner.name} onChange={(e) => setPartner({ ...partner, name: e.target.value })} required /></label>
        <label>Kind<select value={partner.kind} onChange={(e) => setPartner({ ...partner, kind: e.target.value })}>{["GOVERNMENT", "STATISTICS", "RESEARCH", "PROCESSOR", "INDUSTRY"].map((k) => <option key={k}>{k}</option>)}</select></label>
        <label>Agreement reference (once signed)<input value={partner.agreementRef} onChange={(e) => setPartner({ ...partner, agreementRef: e.target.value })} /></label>
        <button type="submit" className="button">Add partner</button>
      </form>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); void run(() => call("POST", { type: "programme", ...prog }), "Programme added (draft)."); }}>
        <h3>Add a programme</h3>
        <label>Code<input value={prog.code} onChange={(e) => setProg({ ...prog, code: e.target.value.toUpperCase() })} placeholder="MOA-POULTRY-2027" required /></label>
        <label>Name<input value={prog.name} onChange={(e) => setProg({ ...prog, name: e.target.value })} required /></label>
        <label>Partner<select value={prog.partnerOrganisationId} onChange={(e) => setProg({ ...prog, partnerOrganisationId: e.target.value })} required><option value="">Choose</option>{o.partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Purpose<input value={prog.purpose} onChange={(e) => setProg({ ...prog, purpose: e.target.value })} required /></label>
        <fieldset className="agri-datasets"><legend>Datasets</legend>{Object.entries(o.datasets).map(([k, v]) => <label key={k} className="check-line" title={v}><input type="checkbox" checked={prog.datasets.includes(k)} onChange={(e) => setProg({ ...prog, datasets: e.target.checked ? [...prog.datasets, k] : prog.datasets.filter((d) => d !== k) })} /> {k.replace(/_/g, " ").toLowerCase()}</label>)}</fieldset>
        <label>Policy version<input value={prog.policyVersion} onChange={(e) => setProg({ ...prog, policyVersion: e.target.value })} required /></label>
        <label>Policy farmers read<textarea value={prog.policyText} onChange={(e) => setProg({ ...prog, policyText: e.target.value })} rows={4} required /></label>
        <button type="submit" className="button">Add programme</button>
      </form>
    </div>
    {o.programmes.length > 0 && <div className="ds-table-wrap"><table className="ds-table"><thead><tr><th scope="col">Programme</th><th scope="col">Partner</th><th scope="col">Status</th><th scope="col" /></tr></thead><tbody>{o.programmes.map((p) => <tr key={p.id}>
      <th scope="row"><strong>{p.name}</strong><span className="muted"> {p.code} · {p.datasets.length} datasets · policy {p.policyVersion}</span></th><td>{p.partner.name}</td><td>{p.status}</td>
      <td className="agri-actions">
        <button type="button" className="button" onClick={() => void call<Preview>("GET", undefined, `?preview=${p.id}&scope=CONSENTED`).then(setPreview).catch((e) => setErr(e.message))}>Preview</button>
        <button type="button" className="button" onClick={() => void call<Preview>("GET", undefined, `?preview=${p.id}&scope=ALL_FARMS_INTERNAL`).then(setPreview).catch((e) => setErr(e.message))}>Dry run, all farms</button>
        {p.status !== "ACTIVE" && <button type="button" className="button" onClick={() => void run(() => call("PATCH", { id: p.id, status: "ACTIVE" }), "Programme opened.")}>Open</button>}
        {p.status === "ACTIVE" && <button type="button" className="button" onClick={() => void run(() => call("PATCH", { id: p.id, status: "CLOSED" }), "Programme closed.")}>Close</button>}
      </td></tr>)}</tbody></table></div>}
    {err && <p className="dialog-error" role="alert">{err}</p>}
    {msg && <p className="notice" role="status">{msg}</p>}
    {preview && <div className="agri-preview">
      <h3>{preview.scope === "CONSENTED" ? "What it would publish (consenting farms only)" : "Dry run over every farm (internal, never shared)"}</h3>
      <p className="muted">{preview.period.start} to {preview.period.end} · at least {preview.rules.minFarms} farms · no farm above {Math.round(preview.rules.dominanceShare * 100)}% · {preview.rules.publicationDelayDays} days delay</p>
      <table className="ds-table"><thead><tr><th scope="col">Figure</th><th scope="col" className="num">Value</th><th scope="col" className="num">Farms</th><th scope="col">Shown as</th></tr></thead><tbody>{preview.figures.map((f, i) => <tr key={i}>
        <th scope="row">{f.metric.replace(/_/g, " ")}</th><td className="num">{f.published ? `${f.value} ${f.unit}` : "Hidden"}</td><td className="num">{f.contributingFarms}</td><td>{f.published ? `Participants' total · method ${f.methodologyVersion}` : f.detail}</td>
      </tr>)}</tbody></table>
    </div>}
  </section>;
}
