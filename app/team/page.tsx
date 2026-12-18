"use client";

import { useEffect, useMemo, useState } from "react";
import { Nav } from "@/components/nav";
import { SettingsBackLink } from "@/components/page-states";
import { useSession } from "@/components/auth-gate";
import { TeamPenAccess } from "@/components/team-pen-access";
import { TypeToConfirm } from "@/components/type-to-confirm";
import { formatDate } from "@/lib/ds-format.mjs";
import "./team.css";

import { canInviteRole, farmRoleLabels as roleLabels, type FarmRole as UserRole, type InviteRole } from "@/lib/farm-roles";

type PendingInvitation = { id: string; email: string; role: InviteRole; expiresAt: string };
type TeamMember = { id: string; name: string; email: string; role: UserRole; createdAt: string };

/** Someone who signs in through Oriya has no email here, only a placeholder address: say how they sign in instead. */
const contactOf = (email: string) => email.endsWith("@oriya.invalid") ? "Signs in through Oriya" : email;

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

async function readJson(response: Response) {
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(data?.error || "The request could not be completed.");
  return data;
}

export default function TeamPage() {
  const session = useSession();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  // Results of the invitation form show beside its button, not off the top of the screen.
  const [fromInvite, setFromInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitations, setInvitations] = useState<PendingInvitation[]>([]);
  const [revokingId, setRevokingId] = useState("");
  const [inviteRole, setInviteRole] = useState<UserRole>("WORKER");
  const [inviteExpiry, setInviteExpiry] = useState("7");
  const [inviteSaving, setInviteSaving] = useState(false);
  const [removing, setRemoving] = useState<TeamMember | null>(null);

  const canAssignManagement = session?.role === "OWNER";
  const options = useMemo<UserRole[]>(
    () => canAssignManagement ? ["OWNER", "MANAGER", "WORKER", "READ_ONLY"] : ["WORKER", "READ_ONLY"],
    [canAssignManagement],
  );

  async function load() {
    setLoading(true);
    try {
      const data = await readJson(await fetch("/api/team", { cache: "no-store" }));
      setMembers(Array.isArray(data.users) ? data.users : []);
      setInvitations(Array.isArray(data.invitations) ? data.invitations : []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the farm team.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteSaving(true);
    setFromInvite(true);
    setError("");
    setMessage("");
    try {
      const data = await readJson(await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole, expiresInDays: Number(inviteExpiry) }),
      }));
      setInvitations(current => [data.invitation, ...current]);
      setInviteEmail("");
      setMessage("Invitation sent to " + data.invitation.email + ".");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create an invitation.");
    } finally {
      setInviteSaving(false);
    }
  }

  async function revokeInvite(id: string) {
    setRevokingId(id);
    setFromInvite(false);
    setError("");
    setMessage("");
    try {
      await readJson(await fetch("/api/team", {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      }));
      setInvitations(current => current.filter(invite => invite.id !== id));
      setMessage("Invitation revoked.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not revoke this invitation.");
    } finally {
      setRevokingId("");
    }
  }

  async function removeMember(member: TeamMember) {
    setFromInvite(false);
    setError("");
    setMessage("");
    await readJson(await fetch("/api/team", {
      method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: member.id }),
    }));
    setMembers(current => current.filter(row => row.id !== member.id));
    setRemoving(null);
    setMessage(member.name + " was removed from the farm and signed out.");
  }

  async function changeRole(member: TeamMember, role: UserRole) {
    if (role === member.role) return;
    setSavingId(member.id);
    setFromInvite(false);
    setError("");
    setMessage("");
    try {
      await readJson(await fetch("/api/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: member.id, role }),
      }));
      setMembers((current) => current.map((row) => row.id === member.id ? { ...row, role } : row));
      setMessage(`${member.name}'s farm role is now ${roleLabels[role]}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update that role.");
    } finally {
      setSavingId("");
    }
  }

  const result = <>
    {error && <div className="notice-danger team-result" role="alert"><strong>Could not complete that action.</strong> {error}</div>}
    {message && <div className="notice-card team-result" role="status"><strong>{message}</strong></div>}
  </>;

  return <div className="shell">
    <header className="topbar"><div className="brand"><div><h1>Farm team</h1><p>Manage access to production and business records. Give each person the access they need to do their work, without giving everyone control of the farm.</p></div></div></header>
    <Nav/>
    <main id="main" tabIndex={-1} className="main">
      <SettingsBackLink path="/team" />
      {!fromInvite && result}

      <section className="section dashboard-grid">
        <div className="card metric-card"><div className="metric-label">Team members</div><div className="metric-value">{members.length}</div><div className="metric-foot">accounts attached to this farm</div></div>
        <div className="card metric-card"><div className="metric-label">Owners</div><div className="metric-value">{members.filter((member) => member.role === "OWNER").length}</div><div className="metric-foot">full farm control</div></div>
        <div className="card metric-card"><div className="metric-label">Supervisors</div><div className="metric-value">{members.filter((member) => member.role === "MANAGER").length}</div><div className="metric-foot">operational administration</div></div>
        <div className="card metric-card"><div className="metric-label">Farm Hands</div><div className="metric-value">{members.filter((member) => member.role === "WORKER").length}</div><div className="metric-foot">record normal farm work</div></div>
      </section>

      <section className="section card">
        <div className="section-head"><div><h2>Farm members</h2><p>Role changes and removals take effect straight away. A farm always keeps at least one owner.</p></div></div>
        {loading ? <p role="status">Loading farm members…</p> : members.length === 0 ? <div className="ds-empty"><strong>No team members are configured.</strong><span>Complete the initial owner setup before inviting the rest of the farm team.</span></div> : <><div className="team-list" role="table" aria-label="Farm members and pending invitations">
          <div className="team-list-head" role="row"><span aria-hidden="true"/><span role="columnheader">Person</span><span role="columnheader">Access</span><span role="columnheader">Joined</span><span role="columnheader" className="visually-hidden">Actions</span></div>
          {members.map((member) => {
            const self = member.id === session?.id;
            const locked = self || (session?.role === "MANAGER" && (member.role === "OWNER" || member.role === "MANAGER"));
            return <div className="team-row" role="row" key={member.id}>
              <span className="team-avatar" aria-hidden="true">{initials(member.name)}</span>
              <div className="team-person" role="cell"><strong><span className="team-name">{member.name}</span>{self && <span className="ds-chip plain">You</span>}</strong><span className="team-contact">{contactOf(member.email)}</span></div>
              <div className="team-role" role="cell"><select aria-label={"Access for " + member.name} value={member.role} disabled={savingId === member.id || locked} onChange={(event) => void changeRole(member, event.target.value as UserRole)}>
                {!options.includes(member.role) && <option value={member.role}>{roleLabels[member.role]}</option>}
                {options.map((role) => <option value={role} key={role}>{roleLabels[role]}</option>)}
              </select></div>
              <div className="team-meta" role="cell">{savingId === member.id ? "Saving…" : <><span className="team-when">Joined </span>{formatDate(member.createdAt)}</>}</div>
              <div className="team-actions" role="cell">{!locked && <button type="button" className="button" onClick={() => setRemoving(member)}>Remove</button>}</div>
            </div>;
          })}
          {invitations.length > 0 && <div className="team-subhead" role="row"><span role="cell">Waiting to join</span></div>}
          {invitations.map(invitation => <div className="team-row" role="row" key={invitation.id}>
            <span className="team-avatar is-invite" aria-hidden="true">@</span>
            <div className="team-person" role="cell"><strong><span className="team-name">{invitation.email}</span></strong><span className="team-contact">Invitation sent</span></div>
            <div className="team-role" role="cell"><span className="ds-chip plain">{roleLabels[invitation.role]}</span></div>
            <div className="team-meta" role="cell">Expires {formatDate(invitation.expiresAt)}</div>
            <div className="team-actions" role="cell">{canInviteRole(session?.role ?? "", invitation.role) && <button type="button" className="button" disabled={Boolean(revokingId)} onClick={() => void revokeInvite(invitation.id)}>{revokingId === invitation.id ? "Revoking…" : "Revoke"}</button>}</div>
          </div>)}
        </div>
        {members.some((member) => member.id === session?.id) && <p className="team-note">Your own access is locked here so you cannot lock yourself out. Ask another owner to change it.</p>}</>}
      </section>

      <section className="section card">
        <div className="section-head"><div><h2>Invite a team member</h2><p>They get a single-use link, enter their name and set a password to join this farm.</p></div></div>
        <form className="team-invite" onSubmit={createInvite}>
          <label>Email<input type="email" value={inviteEmail} onChange={event => setInviteEmail(event.target.value)} maxLength={254} required placeholder="name@example.com" /></label>
          <label>Role<select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as UserRole)}>
            {options.filter((role) => role !== "OWNER").map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
          </select></label>
          <label>Link expires<select value={inviteExpiry} onChange={(event) => setInviteExpiry(event.target.value)}>
            <option value="1">1 day</option><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option>
          </select></label>
          <button className="button button-primary" type="submit" disabled={inviteSaving}>{inviteSaving ? "Sending…" : "Send invitation"}</button>
        </form>
        {fromInvite && result}
      </section>

      <TeamPenAccess members={members}/>

      <TypeToConfirm open={removing !== null} word="REMOVE" title={"Remove " + (removing?.name ?? "this person") + "?"} actionLabel="Remove from farm" onClose={() => setRemoving(null)} onConfirm={async () => { if (removing) await removeMember(removing); }}>
        <p>{removing?.name} is signed out on every device and can no longer open this farm. Their account, password and pen access are deleted.</p>
        <p>The farm records they entered stay, and the history keeps them. To bring them back, send a new invitation.</p>
      </TypeToConfirm>

      <section className="section card">
        <div className="section-head"><div><h2>What each role can do</h2><p>Flockence checks these limits on every action, not only by hiding buttons.</p></div></div>
        <div className="grid2 team-guide">
          <div><strong>Owner</strong><p className="muted">Full farm access, including team roles, settings, financial configuration, stock setup and operational records.</p></div>
          <div><strong>Supervisor</strong><p className="muted">Manage most farm setup and operations. Can invite Farm Hands and Read Only users. Owner and Supervisor role changes require an Owner.</p></div>
          <div><strong>Farm Hand</strong><p className="muted">Record daily flock checks, mortality, weights, feed usage, egg collections and routine operational events. Can be limited to the pens they work in.</p></div>
          <div><strong>Read Only</strong><p className="muted">Review records and reports without submitting changes.</p></div>
        </div>
      </section>
    </main>
  </div>;
}
