// Partner onboarding rules: no database, no network, so they can be tested on their own.
// Who may get an emailed link, which domains an organisation may claim, and how a domain proves it is theirs.

export const LINK_MINUTES = 15;
export const SESSION_HOURS = 8;
export const VERIFY_PREFIX = "flockence-domain-verification=";
/** The DNS name a domain's IT team adds the TXT record to (a dedicated label, so their main records stay untouched). */
export const verifyRecordName = (domain) => `_flockence.${domain}`;
export const verifyRecordValue = (token) => VERIFY_PREFIX + token;

/**
 * Personal and free mail providers. A domain on this list can never be claimed for joining, because anyone can make an
 * address there. People with such addresses can still be invited by name by a steward.
 */
export const PUBLIC_EMAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.uk", "ymail.com", "rocketmail.com", "outlook.com", "hotmail.com",
  "hotmail.co.uk", "live.com", "msn.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com",
  "pm.me", "gmx.com", "gmx.net", "mail.com", "yandex.com", "yandex.ru", "zoho.com", "zohomail.com", "tutanota.com",
  "tuta.io", "fastmail.com", "hey.com", "caribsurf.com", "sunbeach.net", "flowmail.com", "qq.com", "163.com",
]);

const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+)$/;

/** A lower-cased address, or null when it is not a plain, sensible email address. */
export function normaliseEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return null;
  return email;
}

export const emailDomain = (email) => email.slice(email.lastIndexOf("@") + 1);

/** Checks a domain a steward wants to register for an organisation. */
export function checkDomain(value) {
  if (typeof value !== "string") return { error: "Enter a domain, for example agriculture.gov.bb." };
  const domain = value.trim().toLowerCase().replace(/^@/, "").replace(/\.$/, "");
  if (!normaliseEmail("x@" + domain) || domain.length > 253) return { error: "That is not a domain name. Enter it like agriculture.gov.bb, without https:// or a path." };
  if (PUBLIC_EMAIL_DOMAINS.has(domain)) return { error: "That is a public email provider: anyone can get an address there. Invite those people by name instead." };
  if (domain === "flockence.com" || domain.endsWith(".flockence.com") || domain === "oriya.si" || domain.endsWith(".oriya.si")) return { error: "Flockence's own domains cannot be used for partner joining." };
  if (!domain.includes(".") || /^\d+(\.\d+)+$/.test(domain)) return { error: "Enter a full domain name." };
  return { domain };
}

/** The domains an address could join through: its own domain, then each parent (staff@moa.gov.bb matches gov.bb only if registered). */
export function candidateDomains(email) {
  const parts = emailDomain(email).split(".");
  const list = [];
  for (let i = 0; i < parts.length - 1; i++) list.push(parts.slice(i).join("."));
  return list;
}

/** Whether a DNS TXT lookup (as node:dns resolveTxt returns it: chunks per record) contains the verification value. */
export function txtHasToken(records, token) {
  if (!Array.isArray(records) || typeof token !== "string" || token.length < 20) return false;
  const want = verifyRecordValue(token);
  return records.some((chunks) => (Array.isArray(chunks) ? chunks.join("") : String(chunks)).trim() === want);
}

/**
 * What an emailed address may get. Nothing is told back to the person either way (the answer on screen is always the
 * same), so this cannot be used to find out who has access.
 *  - SIGN_IN: an invited or active account of an active organisation
 *  - JOIN: no account, and the address is at a verified domain of an active organisation
 *  - NONE: everything else (revoked, pending approval, suspended organisation, unknown domain)
 */
export function decideStart({ account, domain }) {
  if (account) {
    if (account.partnerStatus !== "ACTIVE") return "NONE";
    return account.status === "ACTIVE" || account.status === "INVITED" ? "SIGN_IN" : "NONE";
  }
  if (domain && domain.verifiedAt && domain.partnerStatus === "ACTIVE") return "JOIN";
  return "NONE";
}

/** The account a confirmed join creates: AUTO domains give view-only access at once, otherwise it waits for approval. */
export function joinOutcome(joinPolicy) {
  return joinPolicy === "AUTO" ? { status: "ACTIVE", role: "VIEWER" } : { status: "PENDING", role: "VIEWER" };
}

export function checkName(value) {
  const name = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (name.length < 2 || name.length > 80) return { error: "Enter your name (2 to 80 characters)." };
  if (/[<>{}\u0000-\u001f]/.test(name)) return { error: "Use letters, spaces and ordinary punctuation in your name." };
  return { name };
}

/** One-time tokens are 32 random bytes in base64url (43 characters). */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** "j•••@agriculture.gov.bb": enough for the person to recognise their address, nothing more. */
export function maskEmail(email) {
  const at = email.lastIndexOf("@");
  return email.slice(0, 1) + "•••" + email.slice(at);
}
