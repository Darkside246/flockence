import { createHash, randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { prisma } from "@/lib/prisma";
import { runUnscoped } from "@/lib/farm-scope";
import { sendEmail } from "@/lib/mail";
import { partnerBaseUrl } from "@/lib/portal-host.mjs";
import {
  candidateDomains, checkDomain, checkName, decideStart, joinOutcome, LINK_MINUTES, maskEmail, normaliseEmail,
  SESSION_HOURS, TOKEN_PATTERN, txtHasToken, verifyRecordName, verifyRecordValue,
} from "@/lib/partner-rules.mjs";

/**
 * Partner accounts (people at a ministry, bank, university or processor, with no farm). Security model:
 *  - A separate identity and cookie from farm accounts: a partner session is read only by the Studio, so it can never
 *    open a farm page or API, and a farm session never becomes a partner one.
 *  - No passwords: sign-in is a one-time link to the person's work email, so their organisation's own email security
 *    (its multi-factor sign-in, its leaver process) decides who can read it. Nothing to steal or reuse from us.
 *  - Links: 32 random bytes, only the hash stored, 15 minutes, single use, spent only by a button press (never by
 *    opening the page), and carried after "#" so the token never reaches server logs, proxies or Referer headers.
 *  - Sessions: hash stored, 8 hours at most, HttpOnly, Secure, SameSite=Strict, checked against the account and the
 *    organisation on every request, so a revocation or suspension ends access at once.
 *  - The same answer on screen whatever the address, and rate limits per address and per network address.
 *  - Nothing flows to the partner's systems: no webhooks, no API keys, no single sign-on trust, no data in emails. The
 *    only outbound traffic is the email itself and a DNS lookup of the organisation's public verification record.
 */

export const PARTNER_COOKIE = process.env.NODE_ENV === "production" ? "__Host-flockence_partner" : "flockence_partner";
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const clip = (s: string, n = 200) => s.slice(0, n);

/** Where partner emails point: the partner portal (PORTAL_URL) when configured, otherwise the main site. */
function appUrl() {
  return partnerBaseUrl();
}

export async function partnerEvent(action: string, actor: string, opts: { partnerOrganisationId?: string | null; accountId?: string | null; detail?: string } = {}) {
  await runUnscoped(() => prisma.partnerAuthEvent.create({ data: {
    action, actor: clip(actor), partnerOrganisationId: opts.partnerOrganisationId ?? null, accountId: opts.accountId ?? null,
    detail: opts.detail ? clip(opts.detail, 300) : null,
  } })).catch(() => undefined);
}

async function issueLink(email: string, purpose: "SIGN_IN" | "JOIN") {
  const token = newToken();
  await runUnscoped(() => prisma.partnerLink.create({ data: { tokenHash: digest(token), email, purpose, expiresAt: new Date(Date.now() + LINK_MINUTES * 60_000) } }));
  return token;
}

async function sendLink(email: string, token: string, kind: "SIGN_IN" | "JOIN" | "INVITE", organisation: string) {
  const base = appUrl();
  if (!base) return false;
  const url = `${base}/partners/continue#t=${token}`;
  const opening = kind === "INVITE" ? `You have been given access to the Flockence AgriData Studio for ${organisation}.`
    : kind === "JOIN" ? `Confirm this address to ask for access to the Flockence AgriData Studio for ${organisation}.`
    : `Here is your sign-in link for the Flockence AgriData Studio (${organisation}).`;
  return sendEmail(email, {
    subject: kind === "SIGN_IN" ? "Your Flockence AgriData sign-in link" : "Flockence AgriData Studio access",
    text: `${opening}\n\nOpen this link and press the button on the page. It works once and expires in ${LINK_MINUTES} minutes.\n\n${url}\n\n`
      + `If you did not ask for this, ignore this email: nothing happens unless the link is used. Flockence never asks for a password by email.`,
  });
}

/**
 * Step 1: someone enters their work email. Sends a sign-in or join link when the address qualifies; otherwise nothing.
 * The caller always shows the same message.
 */
export async function startPartnerEmail(value: unknown): Promise<{ ok: true; sent: "SIGN_IN" | "JOIN" | "NONE" } | { error: string }> {
  const email = normaliseEmail(value);
  if (!email) return { error: "Enter your work email address." };
  const { account, domain } = await runUnscoped(async () => {
    const account = await prisma.partnerAccount.findUnique({ where: { email }, select: { status: true, partner: { select: { status: true, name: true } } } });
    const domains = account ? [] : await prisma.partnerDomain.findMany({ where: { domain: { in: candidateDomains(email) } }, select: { domain: true, verifiedAt: true, partner: { select: { status: true, name: true } } } });
    // The most specific registered domain wins (staff@moa.gov.bb: moa.gov.bb before gov.bb).
    const domain = domains.sort((a, b) => b.domain.length - a.domain.length)[0] ?? null;
    return { account, domain };
  });
  const decision = decideStart({
    account: account ? { status: account.status, partnerStatus: account.partner.status } : null,
    domain: domain ? { verifiedAt: domain.verifiedAt, partnerStatus: domain.partner.status } : null,
  });
  if (decision === "NONE") return { ok: true, sent: "NONE" };
  const token = await issueLink(email, decision);
  await sendLink(email, token, decision, (account?.partner.name ?? domain?.partner.name) as string);
  return { ok: true, sent: decision };
}

type LinkRow = { id: string; email: string; purpose: string; expiresAt: Date; usedAt: Date | null };
async function findLink(token: string): Promise<LinkRow | null> {
  if (!TOKEN_PATTERN.test(token)) return null;
  const link = await runUnscoped(() => prisma.partnerLink.findUnique({ where: { tokenHash: digest(token) }, select: { id: true, email: true, purpose: true, expiresAt: true, usedAt: true } }));
  if (!link || link.usedAt || link.expiresAt.getTime() <= Date.now()) return null;
  return link;
}

/** What the link page shows before the button is pressed. Does not spend the link. */
export async function previewPartnerLink(token: string) {
  const link = await findLink(token);
  if (!link) return null;
  if (link.purpose === "SIGN_IN") {
    const account = await runUnscoped(() => prisma.partnerAccount.findUnique({ where: { email: link.email }, select: { name: true, status: true, partner: { select: { name: true } } } }));
    return account ? { purpose: "SIGN_IN" as const, email: maskEmail(link.email), organisation: account.partner.name, needsName: account.status === "INVITED" && !account.name } : null;
  }
  const domain = await joinDomain(link.email);
  return domain ? { purpose: "JOIN" as const, email: maskEmail(link.email), organisation: domain.partner.name, needsName: true, approval: domain.joinPolicy !== "AUTO" } : null;
}

async function joinDomain(email: string) {
  const domains = await runUnscoped(() => prisma.partnerDomain.findMany({ where: { domain: { in: candidateDomains(email) }, verifiedAt: { not: null }, partner: { status: "ACTIVE" } }, select: { domain: true, joinPolicy: true, partnerOrganisationId: true, partner: { select: { name: true } } } }));
  return domains.sort((a, b) => b.domain.length - a.domain.length)[0] ?? null;
}

async function createPartnerSession(accountId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600_000);
  await runUnscoped(async () => {
    await prisma.partnerSession.deleteMany({ where: { accountId, expiresAt: { lt: new Date() } } });
    await prisma.partnerSession.create({ data: { accountId, tokenHash: digest(token), expiresAt } });
  });
  return { token, maxAge: SESSION_HOURS * 3600 };
}

/**
 * Step 2: the person presses the button on the link page. Spends the link (exactly once, even if pressed twice at the
 * same moment), then signs in, or creates the join request.
 */
export async function completePartnerLink(token: string, nameInput: unknown): Promise<
  { signedIn: true; session: { token: string; maxAge: number } } | { pending: true; organisation: string } | { error: string; status: number }> {
  const link = await findLink(token);
  const gone = { error: "This link has expired or has already been used. Ask for a new one.", status: 410 };
  if (!link) return gone;
  // A missing name is checked before the link is spent, so a forgotten field does not use it up.
  const spend = async () => (await runUnscoped(() => prisma.partnerLink.updateMany({ where: { id: link.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } }))).count === 1;

  if (link.purpose === "SIGN_IN") {
    const account = await runUnscoped(() => prisma.partnerAccount.findUnique({ where: { email: link.email }, select: { id: true, name: true, status: true, partnerOrganisationId: true, partner: { select: { status: true } } } }));
    if (!account || account.partner.status !== "ACTIVE" || !["ACTIVE", "INVITED"].includes(account.status)) return { error: "This access is no longer available. Contact your Flockence data steward.", status: 403 };
    let name = account.name;
    if (!name) { const checked = checkName(nameInput); if (checked.error) return { error: checked.error, status: 400 }; name = checked.name as string; }
    if (!(await spend())) return gone;
    await runUnscoped(() => prisma.partnerAccount.update({ where: { id: account.id }, data: { status: "ACTIVE", name, lastSignInAt: new Date() } }));
    await partnerEvent(account.status === "INVITED" ? "INVITE_ACCEPTED" : "SIGNED_IN", link.email, { partnerOrganisationId: account.partnerOrganisationId, accountId: account.id });
    return { signedIn: true, session: await createPartnerSession(account.id) };
  }

  const checked = checkName(nameInput);
  if (checked.error) return { error: checked.error, status: 400 };
  const domain = await joinDomain(link.email);
  if (!domain) return { error: "Joining through this email domain is not available any more.", status: 403 };
  if (!(await spend())) return gone;
  const outcome = joinOutcome(domain.joinPolicy);
  const account = await runUnscoped(async () => {
    const existing = await prisma.partnerAccount.findUnique({ where: { email: link.email }, select: { id: true } });
    if (existing) return null;
    return prisma.partnerAccount.create({ data: { partnerOrganisationId: domain.partnerOrganisationId, email: link.email, name: checked.name as string, role: outcome.role, status: outcome.status, joinedVia: "DOMAIN", lastSignInAt: outcome.status === "ACTIVE" ? new Date() : null } });
  });
  if (!account) return { error: "An account already exists for this address. Ask for a sign-in link instead.", status: 409 };
  await partnerEvent(outcome.status === "ACTIVE" ? "JOINED" : "JOIN_REQUESTED", link.email, { partnerOrganisationId: domain.partnerOrganisationId, accountId: account.id, detail: domain.domain });
  if (outcome.status === "PENDING") return { pending: true, organisation: domain.partner.name };
  return { signedIn: true, session: await createPartnerSession(account.id) };
}

export function partnerCookieFromRequest(request: Request) {
  const part = (request.headers.get("cookie") ?? "").split(";").map((p) => p.trim()).find((p) => p.startsWith(PARTNER_COOKIE + "="));
  const token = part ? part.slice(PARTNER_COOKIE.length + 1) : "";
  return TOKEN_PATTERN.test(token) ? token : null;
}

export function partnerCookie(token: string, maxAge: number) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${PARTNER_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

/** The partner signed in on this request, with what their organisation may see; null when none (or no longer allowed). */
export async function partnerFromRequest(request: Request) {
  const token = partnerCookieFromRequest(request);
  if (!token) return null;
  return runUnscoped(async () => {
    const session = await prisma.partnerSession.findUnique({ where: { tokenHash: digest(token) }, select: { expiresAt: true, account: { select: {
      id: true, email: true, name: true, role: true, status: true,
      partner: { select: { id: true, name: true, status: true, programmes: { where: { status: "ACTIVE" }, select: { id: true } } } },
    } } } });
    if (!session || session.expiresAt.getTime() <= Date.now()) return null;
    const a = session.account;
    if (a.status !== "ACTIVE" || a.partner.status !== "ACTIVE") return null;
    return a;
  });
}

export async function signOutPartner(request: Request) {
  const token = partnerCookieFromRequest(request);
  if (token) await runUnscoped(() => prisma.partnerSession.deleteMany({ where: { tokenHash: digest(token) } }));
}

// ---------------------------------------------------------------------------------------------------------------
// Steward management (Studio > Governance > Publishing).
// ---------------------------------------------------------------------------------------------------------------

export async function listOnboarding() {
  return runUnscoped(async () => {
    const [partners, events] = await Promise.all([
      prisma.partnerOrganisation.findMany({ orderBy: { name: "asc" }, select: {
        id: true, name: true, status: true,
        accounts: { orderBy: [{ status: "asc" }, { createdAt: "desc" }], select: { id: true, email: true, name: true, role: true, status: true, joinedVia: true, createdAt: true, lastSignInAt: true } },
        domains: { orderBy: { domain: "asc" }, select: { id: true, domain: true, joinPolicy: true, verifyToken: true, verifiedAt: true } },
      } }),
      prisma.partnerAuthEvent.findMany({ orderBy: { at: "desc" }, take: 40, select: { id: true, action: true, actor: true, detail: true, at: true, partnerOrganisationId: true } }),
    ]);
    return {
      partners: partners.map((p) => ({ ...p, domains: p.domains.map(({ verifyToken, ...d }) => ({ ...d, recordName: verifyRecordName(d.domain), recordValue: verifyRecordValue(verifyToken) })) })),
      events,
    };
  });
}

/** A steward invites a named person (any address, including personal ones). They get a sign-in link at once. */
export async function invitePartnerAccount(actor: string, input: { partnerOrganisationId?: unknown; email?: unknown; name?: unknown; role?: unknown }) {
  const email = normaliseEmail(input.email);
  const partnerId = typeof input.partnerOrganisationId === "string" ? input.partnerOrganisationId : "";
  if (!email || !partnerId) return { error: "Choose the organisation and enter the person's email address." };
  const name = typeof input.name === "string" && input.name.trim() ? checkName(input.name) : { name: "" };
  if ("error" in name && name.error) return { error: name.error };
  const role = input.role === "ANALYST" ? "ANALYST" : "VIEWER";
  const created = await runUnscoped(async () => {
    const partner = await prisma.partnerOrganisation.findUnique({ where: { id: partnerId }, select: { id: true, name: true, status: true } });
    if (!partner) return { error: "Unknown partner organisation." };
    const existing = await prisma.partnerAccount.findUnique({ where: { email }, select: { status: true, partnerOrganisationId: true } });
    if (existing && existing.status !== "REVOKED") return { error: existing.partnerOrganisationId === partnerId ? "That person already has an account for this organisation." : "That address belongs to another organisation's account. Revoke it there first." };
    const account = existing
      ? await prisma.partnerAccount.update({ where: { email }, data: { partnerOrganisationId: partnerId, name: name.name ?? "", role, status: "INVITED", joinedVia: "INVITE", invitedBy: clip(actor), decidedBy: null, decidedAt: null } })
      : await prisma.partnerAccount.create({ data: { partnerOrganisationId: partnerId, email, name: name.name ?? "", role, status: "INVITED", joinedVia: "INVITE", invitedBy: clip(actor) } });
    return { account, partner };
  });
  if ("error" in created) return created;
  await partnerEvent("INVITED", actor, { partnerOrganisationId: partnerId, accountId: created.account.id, detail: maskEmail(email) + " as " + role });
  let emailed = false;
  if (created.partner.status === "ACTIVE") emailed = await sendLink(email, await issueLink(email, "SIGN_IN"), "INVITE", created.partner.name);
  return { account: { id: created.account.id }, emailed, waitingForAgreement: created.partner.status !== "ACTIVE" };
}

/** Approve a join request, change a role, or revoke (which ends every session at once). */
export async function decidePartnerAccount(actor: string, id: string, input: { action?: unknown; role?: unknown }) {
  const action = input.action;
  if (!["APPROVE", "REVOKE", "ROLE"].includes(String(action))) return { error: "Unknown action." };
  const role = input.role === "ANALYST" ? "ANALYST" : "VIEWER";
  const result = await runUnscoped(async () => {
    const account = await prisma.partnerAccount.findUnique({ where: { id }, select: { id: true, email: true, status: true, partnerOrganisationId: true, partner: { select: { name: true, status: true } } } });
    if (!account) return { error: "Unknown account." };
    if (action === "REVOKE") {
      await prisma.partnerAccount.update({ where: { id }, data: { status: "REVOKED", decidedBy: clip(actor), decidedAt: new Date() } });
      await prisma.partnerSession.deleteMany({ where: { accountId: id } });
      return { account, done: "REVOKED" };
    }
    if (action === "APPROVE") {
      if (account.status !== "PENDING") return { error: "Only waiting requests can be approved." };
      await prisma.partnerAccount.update({ where: { id }, data: { status: "ACTIVE", role, decidedBy: clip(actor), decidedAt: new Date() } });
      return { account, done: "APPROVED" };
    }
    if (account.status === "REVOKED") return { error: "Invite the person again instead." };
    await prisma.partnerAccount.update({ where: { id }, data: { role } });
    return { account, done: "ROLE_" + role };
  });
  if ("error" in result) return result;
  await partnerEvent(result.done, actor, { partnerOrganisationId: result.account.partnerOrganisationId, accountId: id, detail: maskEmail(result.account.email) });
  if (result.done === "APPROVED" && result.account.partner.status === "ACTIVE") await sendLink(result.account.email, await issueLink(result.account.email, "SIGN_IN"), "INVITE", result.account.partner.name);
  return { done: result.done };
}

export async function addPartnerDomain(actor: string, input: { partnerOrganisationId?: unknown; domain?: unknown; joinPolicy?: unknown }) {
  const checked = checkDomain(input.domain);
  if (checked.error) return { error: checked.error };
  const partnerId = typeof input.partnerOrganisationId === "string" ? input.partnerOrganisationId : "";
  const joinPolicy = input.joinPolicy === "AUTO" ? "AUTO" : "APPROVAL";
  const result = await runUnscoped(async () => {
    const partner = await prisma.partnerOrganisation.findUnique({ where: { id: partnerId }, select: { id: true } });
    if (!partner) return { error: "Unknown partner organisation." };
    if (await prisma.partnerDomain.findUnique({ where: { domain: checked.domain as string }, select: { id: true } })) return { error: "That domain is already registered to an organisation." };
    return { domain: await prisma.partnerDomain.create({ data: { partnerOrganisationId: partnerId, domain: checked.domain as string, joinPolicy, verifyToken: newToken(), addedBy: clip(actor) } }) };
  });
  if ("error" in result) return result;
  await partnerEvent("DOMAIN_ADDED", actor, { partnerOrganisationId: partnerId, detail: `${result.domain.domain} (${joinPolicy})` });
  return { domain: { id: result.domain.id, recordName: verifyRecordName(result.domain.domain), recordValue: verifyRecordValue(result.domain.verifyToken) } };
}

/** Looks up the organisation's public TXT record. Until it matches, nobody can join through the domain. */
export async function verifyPartnerDomain(actor: string, id: string, lookup: (name: string) => Promise<string[][]> = resolveTxt) {
  const domain = await runUnscoped(() => prisma.partnerDomain.findUnique({ where: { id }, select: { id: true, domain: true, verifyToken: true, verifiedAt: true, partnerOrganisationId: true } }));
  if (!domain) return { error: "Unknown domain." };
  const records = await lookup(verifyRecordName(domain.domain)).catch(() => [] as string[][]);
  if (!txtHasToken(records, domain.verifyToken)) return { verified: false, message: `No matching TXT record at ${verifyRecordName(domain.domain)} yet. DNS changes can take up to an hour to appear.` };
  await runUnscoped(() => prisma.partnerDomain.update({ where: { id }, data: { verifiedAt: new Date() } }));
  await partnerEvent("DOMAIN_VERIFIED", actor, { partnerOrganisationId: domain.partnerOrganisationId, detail: domain.domain });
  return { verified: true };
}

export async function removePartnerDomain(actor: string, id: string) {
  const domain = await runUnscoped(() => prisma.partnerDomain.findUnique({ where: { id }, select: { domain: true, partnerOrganisationId: true } }));
  if (!domain) return { removed: 0 };
  await runUnscoped(() => prisma.partnerDomain.delete({ where: { id } }));
  await partnerEvent("DOMAIN_REMOVED", actor, { partnerOrganisationId: domain.partnerOrganisationId, detail: domain.domain + " (existing accounts kept; revoke them separately)" });
  return { removed: 1 };
}
