"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/studio/icons";

type Account = { id: string; email: string; name: string; role: string; status: string; joinedVia: string; createdAt: string; lastSignInAt: string | null };
type Domain = { id: string; domain: string; joinPolicy: string; verifiedAt: string | null; recordName: string; recordValue: string };
type Partner = { id: string; name: string; status: string; accounts: Account[]; domains: Domain[] };
type Event = { id: string; action: string; actor: string; detail: string | null; at: string; partnerOrganisationId: string | null };

const STATUS: Record<string, string> = { INVITED: "Invited", PENDING: "Waiting for approval", ACTIVE: "Active", REVOKED: "Revoked" };
const ACTION: Record<string, string> = { INVITED: "Invited", INVITE_ACCEPTED: "Accepted invitation", SIGNED_IN: "Signed in", JOIN_REQUESTED: "Asked to join", JOINED: "Joined", APPROVED: "Approved", REVOKED: "Revoked", ROLE_VIEWER: "Made viewer", ROLE_ANALYST: "Made analyst", DOMAIN_ADDED: "Domain added", DOMAIN_VERIFIED: "Domain verified", DOMAIN_REMOVED: "Domain removed" };

/**
 * Partner accounts for people with no farm. Two ways in, both ending in an emailed one-time link (no passwords):
 *  1. Invite a named person (any address).
 *  2. Register the organisation's work domain; once its IT team adds a DNS TXT record, staff at that domain can ask to
 *     join from /partners, and a steward approves each one (or, if chosen, they get view-only access at once).
 */
export function PartnerOnboarding() {
  const [data, setData] = useState<{ partners: Partner[]; events: Event[] } | null>(null), [error, setError] = useState("");
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState("");
  const [invite, setInvite] = useState({ partnerOrganisationId: "", email: "", name: "", role: "VIEWER" });
  const [domain, setDomain] = useState({ partnerOrganisationId: "", domain: "", joinPolicy: "APPROVAL" });
  const load = useCallback(() => fetch("/api/studio/onboarding", { cache: "no-store" }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Could not load."); setData(d); }).catch((e) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  async function op(body: Record<string, unknown>, done: (d: Record<string, unknown>) => string) {
    setBusy(true); setMsg("");
    const r = await fetch("/api/studio/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setBusy(false); setConfirm("");
    setMsg(r.ok ? done(d) : d.error || "That did not work.");
    if (r.ok) void load();
    return r.ok;
  }
  const copy = (text: string) => { void navigator.clipboard?.writeText(text).then(() => setMsg("Copied.")).catch(() => undefined); };

  const partners = data?.partners ?? [];
  const pick = (value: string, set: (v: string) => void) => <label className="st-field"><span>Organisation</span><select className="st-select" value={value} onChange={(e) => set(e.target.value)} required><option value="">Choose…</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status !== "ACTIVE" ? ` (${p.status.toLowerCase()})` : ""}</option>)}</select></label>;

  return <section className="st-card" style={{ marginTop: 20 }}>
    <div className="st-card-head"><div className="st-card-title"><h2>Partner accounts</h2><p>People at partner organisations who have no farm. They sign in with a one-time link to their work email; no passwords.</p></div></div>
    <div className="st-card-body st-query">
      {error && <div className="st-alert is-error" role="alert"><Icon name="warning" /><span>{error}</span></div>}
      {!data && !error && <div className="st-skeleton" style={{ height: 160 }} />}
      {data && partners.length === 0 && <p style={{ color: "var(--st-muted)" }}>No partner organisations yet. Add one in the platform console first.</p>}
      {data && partners.length > 0 && <>
        <h3 className="st-group-label">Invite a person</h3>
        <form className="st-query-row" style={{ gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 0.8fr) auto" }}
          onSubmit={(e) => { e.preventDefault(); void op({ op: "invite", ...invite }, (d) => d.waitingForAgreement ? "Invited. The link is sent once the organisation's agreement is active." : d.emailed ? "Invited. A sign-in link is on its way to them." : "Invited, but the email could not be sent (check the email settings). They can ask for a link at /partners.").then((ok) => ok && setInvite((f) => ({ ...f, email: "", name: "" }))); }}>
          {pick(invite.partnerOrganisationId, (v) => setInvite((f) => ({ ...f, partnerOrganisationId: v })))}
          <label className="st-field"><span>Email</span><input className="st-input" type="email" value={invite.email} onChange={(e) => setInvite((f) => ({ ...f, email: e.target.value }))} required /></label>
          <label className="st-field"><span>Name (optional)</span><input className="st-input" value={invite.name} maxLength={80} onChange={(e) => setInvite((f) => ({ ...f, name: e.target.value }))} /></label>
          <label className="st-field"><span>Access</span><select className="st-select" value={invite.role} onChange={(e) => setInvite((f) => ({ ...f, role: e.target.value }))}><option value="VIEWER">Viewer</option><option value="ANALYST">Analyst</option></select></label>
          <button type="submit" className="st-btn st-btn-primary" disabled={busy} style={{ alignSelf: "end" }}><Icon name="plus" />Invite</button>
        </form>

        <h3 className="st-group-label">Let a whole organisation ask to join</h3>
        <form className="st-query-row" style={{ gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1.4fr) minmax(0, 1.2fr) auto" }}
          onSubmit={(e) => { e.preventDefault(); void op({ op: "domain-add", ...domain }, () => "Domain added. Send the DNS record below to the organisation's IT team, then press Check.").then((ok) => ok && setDomain((f) => ({ ...f, domain: "" }))); }}>
          {pick(domain.partnerOrganisationId, (v) => setDomain((f) => ({ ...f, partnerOrganisationId: v })))}
          <label className="st-field"><span>Work email domain</span><input className="st-input" value={domain.domain} placeholder="agriculture.gov.bb" onChange={(e) => setDomain((f) => ({ ...f, domain: e.target.value }))} required /></label>
          <label className="st-field"><span>New people</span><select className="st-select" value={domain.joinPolicy} onChange={(e) => setDomain((f) => ({ ...f, joinPolicy: e.target.value }))}><option value="APPROVAL">A steward approves each one</option><option value="AUTO">View-only access at once</option></select></label>
          <button type="submit" className="st-btn" disabled={busy} style={{ alignSelf: "end" }}><Icon name="plus" />Add domain</button>
        </form>
        {msg && <p role="status" style={{ fontSize: 13, color: "var(--st-text-2)" }}>{msg}</p>}
        <p style={{ fontSize: 12, color: "var(--st-muted)" }}>A domain works only after the organisation proves it owns it with a DNS record, so nobody can claim someone else&apos;s domain. Public mail providers (Gmail, Outlook and the like) can never be registered. Revoking someone ends their session at once.</p>

        {partners.map((p) => <div key={p.id} style={{ display: "grid", gap: 8, paddingTop: 8, borderTop: "1px solid var(--st-border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><strong>{p.name}</strong><span className="st-badge">{p.status}</span>{p.status !== "ACTIVE" && <span style={{ color: "var(--st-muted)", fontSize: 12 }}>Nobody can sign in until the organisation is active.</span>}</div>
          {p.domains.map((d) => <div key={d.id} className="st-alert" style={{ alignItems: "flex-start" }}>
            <Icon name={d.verifiedAt ? "quality" : "info"} />
            <div style={{ display: "grid", gap: 4, minWidth: 0, flex: 1 }}>
              <span><strong>@{d.domain}</strong> · {d.joinPolicy === "AUTO" ? "view-only at once" : "approval needed"} · {d.verifiedAt ? `verified ${new Date(d.verifiedAt).toLocaleDateString()}` : "not verified yet"}</span>
              {!d.verifiedAt && <span style={{ fontSize: 12, color: "var(--st-text-2)", overflowWrap: "anywhere" }}>DNS TXT record: name <code>{d.recordName}</code>, value <code>{d.recordValue}</code> <button type="button" className="st-btn st-btn-sm" onClick={() => copy(`${d.recordName} TXT "${d.recordValue}"`)}>Copy</button></span>}
            </div>
            <span style={{ display: "flex", gap: 6 }}>
              {!d.verifiedAt && <button type="button" className="st-btn st-btn-sm" disabled={busy} onClick={() => void op({ op: "domain-verify", id: d.id }, (r) => r.verified ? "Domain verified. Staff there can now ask to join at /partners." : String(r.message))}>Check</button>}
              <button type="button" className="st-btn st-btn-sm st-btn-danger" disabled={busy} onBlur={() => setConfirm("")} onClick={() => confirm === d.id ? void op({ op: "domain-remove", id: d.id }, () => "Domain removed. People who already joined keep their access until revoked.") : setConfirm(d.id)}>{confirm === d.id ? "Confirm remove" : "Remove"}</button>
            </span>
          </div>)}
          {p.accounts.length === 0 ? <p style={{ color: "var(--st-muted)", fontSize: 13 }}>No partner accounts yet.</p> :
            <div className="st-table-wrap"><table className="st-table"><thead><tr><th scope="col">Person</th><th scope="col">Status</th><th scope="col">Access</th><th scope="col">Last sign-in</th><th scope="col"><span className="st-sr">Actions</span></th></tr></thead>
              <tbody>{p.accounts.map((a) => <tr key={a.id} style={{ opacity: a.status === "REVOKED" ? 0.55 : 1 }}>
                <td>{a.name || "Not given yet"}<div style={{ color: "var(--st-muted)", fontSize: 12 }}>{a.email}</div></td>
                <td>{STATUS[a.status] ?? a.status}<div style={{ color: "var(--st-muted)", fontSize: 12 }}>{a.joinedVia === "DOMAIN" ? "through domain" : "invited"}</div></td>
                <td>{a.status === "REVOKED" ? "—" : <select className="st-select" aria-label={`Access for ${a.email}`} value={a.role} disabled={busy} onChange={(e) => void op({ op: "decide", id: a.id, action: a.status === "PENDING" ? "APPROVE" : "ROLE", role: e.target.value }, () => a.status === "PENDING" ? "Approved." : "Access changed.")}><option value="VIEWER">Viewer</option><option value="ANALYST">Analyst</option></select>}</td>
                <td>{a.lastSignInAt ? new Date(a.lastSignInAt).toLocaleString() : "Never"}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {a.status === "PENDING" && <button type="button" className="st-btn st-btn-sm st-btn-primary" disabled={busy} onClick={() => void op({ op: "decide", id: a.id, action: "APPROVE", role: a.role }, () => "Approved. They have been emailed a sign-in link.")}>Approve</button>}{" "}
                  {a.status !== "REVOKED" && <button type="button" className="st-btn st-btn-sm st-btn-danger" disabled={busy} onBlur={() => setConfirm("")} onClick={() => confirm === a.id ? void op({ op: "decide", id: a.id, action: "REVOKE" }, () => "Revoked. Their session has ended.") : setConfirm(a.id)}>{confirm === a.id ? "Confirm" : a.status === "PENDING" ? "Decline" : "Revoke"}</button>}
                </td>
              </tr>)}</tbody></table></div>}
        </div>)}

        {data.events.length > 0 && <details>
          <summary style={{ cursor: "pointer", fontSize: 13 }}>Recent account activity ({data.events.length})</summary>
          <div className="st-table-wrap" style={{ marginTop: 8 }}><table className="st-table"><thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Who</th><th scope="col">Detail</th></tr></thead>
            <tbody>{data.events.map((e) => <tr key={e.id}><td>{new Date(e.at).toLocaleString()}</td><td>{ACTION[e.action] ?? e.action}</td><td>{e.actor}</td><td>{e.detail ?? ""}</td></tr>)}</tbody></table></div>
        </details>}
      </>}
    </div>
  </section>;
}
