"use client";

import { type FormEvent, useEffect, useState } from "react";
import type { CaptchaMode } from "@/lib/signup-captcha";
import { useAccountCaptcha } from "@/components/account-captcha";
import { Message, Shell } from "@/components/auth-form";

/**
 * Partner sign-in and joining, in one step: enter your work email, then open the link we send. No password to make or
 * remember. Invited people and people at a verified organisation domain get a link; everyone sees the same answer.
 */
export function PartnerStart({ captchaSiteKey, captchaMode }: { captchaSiteKey: string | null; captchaMode: CaptchaMode }) {
  const captcha = useAccountCaptcha(captchaSiteKey, captchaMode, "login");
  const [email, setEmail] = useState(""), [message, setMessage] = useState(""), [error, setError] = useState(""), [loading, setLoading] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (loading || !captcha.ready) return;
    setError(""); setMessage(""); setLoading(true);
    try {
      const r = await fetch("/api/partners/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, captchaToken: await captcha.responseToken() }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "That did not work. Try again.");
      setMessage(data.message);
    } catch (err) { setError(err instanceof Error ? err.message : "That did not work. Try again."); } finally { captcha.reset(); setLoading(false); }
  }
  return <Shell title="AgriData Studio for partners" subtitle="Ministries, statistics offices, banks, researchers and processors working with Flockence.">
    <form className="form" onSubmit={submit}>
      <label>Work email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@agriculture.gov.bb" required /></label>
      <Message error={error} success={message} />
      {captcha.widget}
      <button className="button button-primary" disabled={loading || !captcha.ready}>{loading ? "Sending…" : "Email me a sign-in link"}</button>
      <ul className="partner-notes">
        <li>No password: we email a one-time link that works for 15 minutes.</li>
        <li>Invited by Flockence, or your organisation&apos;s email domain is registered? The same link signs you in or lets you ask to join.</li>
        <li>You see only figures your organisation&apos;s agreement covers, never an individual farm.</li>
      </ul>
      <div className="auth-links"><a href="/login?next=%2Fstudio">Flockence farm account or data steward</a></div>
    </form>
  </Shell>;
}

type Link = { purpose: "SIGN_IN" | "JOIN"; email: string; organisation: string; needsName: boolean; approval?: boolean };

/** The page an emailed link opens. Opening it does nothing; the button spends the link. */
export function PartnerContinue() {
  const [token, setToken] = useState<string | null>(null);
  const [link, setLink] = useState<Link | null>(null);
  const [name, setName] = useState(""), [error, setError] = useState(""), [loading, setLoading] = useState(false), [pending, setPending] = useState("");
  useEffect(() => {
    const t = new URLSearchParams(window.location.hash.slice(1)).get("t") ?? "";
    // Take the token out of the address bar at once, so it is not left in history or on a shared screen.
    window.history.replaceState(null, "", window.location.pathname);
    setToken(t);
    if (!t) { setError("This link is not complete. Open it again from the email."); return; }
    fetch("/api/partners/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: t }) })
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "This link cannot be used."); setLink(d.link); })
      .catch((e) => setError(e instanceof Error ? e.message : "This link cannot be used."));
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token || loading) return;
    setError(""); setLoading(true);
    try {
      const r = await fetch("/api/partners/continue", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, name }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "That did not work.");
      if (d.pending) { setPending(d.organisation); return; }
      window.location.assign("/studio");
    } catch (err) { setError(err instanceof Error ? err.message : "That did not work."); setLoading(false); }
  }
  if (pending) return <Shell title="Request sent" subtitle={`Your request to join ${pending} is with the Flockence data steward.`}>
    <p className="auth-message auth-success">We will email you a sign-in link once it is approved. Nothing else is needed from you.</p>
  </Shell>;
  if (!link) return <Shell title="AgriData Studio for partners" subtitle={error ? "This link cannot be used" : "Checking your link…"}>
    <Message error={error} success="" />
    {error && <div className="auth-links"><a href="/partners">Ask for a new link</a></div>}
  </Shell>;
  const joining = link.purpose === "JOIN";
  return <Shell title={joining ? `Join ${link.organisation}` : `Sign in for ${link.organisation}`} subtitle={`As ${link.email}`}>
    <form className="form" onSubmit={submit}>
      {link.needsName && <label>Your name<input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} required /></label>}
      {joining && <p className="partner-notes">{link.approval ? "A Flockence data steward approves each new person. You will get an email when you can sign in." : "You will get view-only access straight away."}</p>}
      <Message error={error} success="" />
      <button className="button button-primary" disabled={loading}>{loading ? "One moment…" : joining ? (link.approval ? "Ask to join" : "Join and open the Studio") : "Sign in to the Studio"}</button>
      <p className="partner-notes">Signed in for 8 hours on this browser. Use your organisation&apos;s own computer; sign out when you finish.</p>
    </form>
  </Shell>;
}
