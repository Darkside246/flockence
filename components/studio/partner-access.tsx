"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/studio/icons";

type Member = { id: string; userId: string; name: string; email: string; role: string; createdAt: string; revokedAt: string | null; addedBy: string };
type Partner = { id: string; name: string; kind: string; status: string; members: Member[]; programmes: Array<{ id: string; name: string; status: string }> };

/**
 * Partner sign-in: link a person's existing Flockence account to a partner organisation. They then see the Studio with
 * only that organisation's ACTIVE programmes (plus demo data), never the all-farms view or governance pages.
 */
export function PartnerAccess() {
  const [partners, setPartners] = useState<Partner[] | null>(null), [error, setError] = useState("");
  const [form, setForm] = useState({ partnerOrganisationId: "", email: "", role: "ANALYST" }), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const load = useCallback(() => fetch("/api/studio/partners", { cache: "no-store" }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Could not load."); setPartners(d.partners); }).catch((e) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    const r = await fetch("/api/studio/partners", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setMsg(d.error || "Could not add."); return; }
    setMsg("Access added. They can open the Studio from their own sign-in."); setForm((f) => ({ ...f, email: "" })); void load();
  }
  async function revoke(id: string) {
    if (confirmId !== id) { setConfirmId(id); return; }
    await fetch(`/api/studio/partners?id=${encodeURIComponent(id)}`, { method: "DELETE" }); setConfirmId(""); void load();
  }
  return <section className="st-card" style={{ marginTop: 20 }}>
    <div className="st-card-head"><div className="st-card-title"><h2>Linked farm accounts</h2><p>People who already have a Flockence farm account and also work for a partner organisation</p></div></div>
    <div className="st-card-body st-query">
      {error && <div className="st-alert is-error" role="alert"><Icon name="warning" /><span>{error}</span></div>}
      {!partners && !error && <div className="st-skeleton" style={{ height: 120 }} />}
      {partners && partners.length === 0 && <p style={{ color: "var(--st-muted)" }}>No partner organisations yet. Add one in the platform console first.</p>}
      {partners && partners.length > 0 && <>
        <form className="st-query-row" onSubmit={add} style={{ gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 1.5fr) minmax(0, 0.8fr) auto" }}>
          <label className="st-field"><span>Partner</span><select className="st-select" value={form.partnerOrganisationId} onChange={(e) => setForm((f) => ({ ...f, partnerOrganisationId: e.target.value }))} required><option value="">Choose…</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status !== "ACTIVE" ? ` (${p.status.toLowerCase()})` : ""}</option>)}</select></label>
          <label className="st-field"><span>Their Flockence account email</span><input className="st-input" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required /></label>
          <label className="st-field"><span>Access</span><select className="st-select" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}><option value="ANALYST">Analyst</option><option value="VIEWER">Viewer</option></select></label>
          <button type="submit" className="st-btn st-btn-primary" disabled={busy} style={{ alignSelf: "end" }}><Icon name="plus" />Add</button>
        </form>
        {msg && <p role="status" style={{ fontSize: 13, color: "var(--st-text-2)" }}>{msg}</p>}
        <p style={{ fontSize: 12, color: "var(--st-muted)" }}>Analysts can explore and save dashboards; viewers can read and export. A partner sees only its organisation&apos;s active programmes, and only while the organisation is active.</p>
        {partners.map((p) => <div key={p.id} style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><strong>{p.name}</strong><span className="st-badge">{p.status}</span><span style={{ color: "var(--st-muted)", fontSize: 12 }}>{p.programmes.filter((x) => x.status === "ACTIVE").length} active programme(s)</span></div>
          {p.members.length === 0 ? <p style={{ color: "var(--st-muted)", fontSize: 13 }}>No one yet.</p> :
            <div className="st-table-wrap"><table className="st-table"><thead><tr><th scope="col">Person</th><th scope="col">Access</th><th scope="col">Added</th><th scope="col"><span className="st-sr">Revoke</span></th></tr></thead>
              <tbody>{p.members.map((m) => <tr key={m.id} style={{ opacity: m.revokedAt ? 0.55 : 1 }}><td>{m.name}<div style={{ color: "var(--st-muted)", fontSize: 12 }}>{m.email}</div></td><td>{m.role === "VIEWER" ? "Viewer" : "Analyst"}{m.revokedAt ? " · revoked" : ""}</td><td>{new Date(m.createdAt).toLocaleDateString()}<div style={{ color: "var(--st-muted)", fontSize: 12 }}>{m.addedBy}</div></td>
                <td>{!m.revokedAt && <button type="button" className="st-btn st-btn-sm st-btn-danger" onClick={() => void revoke(m.id)} onBlur={() => setConfirmId("")}>{confirmId === m.id ? "Confirm revoke" : "Revoke"}</button>}</td></tr>)}</tbody></table></div>}
        </div>)}
      </>}
    </div>
  </section>;
}
