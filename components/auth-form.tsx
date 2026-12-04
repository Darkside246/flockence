"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import type { CaptchaMode } from "@/lib/signup-captcha";
import { useAccountCaptcha } from "@/components/account-captcha";
import { AUTH_PHOTO } from "@/lib/auth-photo";

/** "Sign in with Oriya" shows only when this server has been linked to Oriya; otherwise it would only lead to an error. */
function OriyaSignIn() {
  const [available, setAvailable] = useState(false);
  useEffect(() => { fetch("/api/auth/oriya/status", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(d => setAvailable(Boolean(d?.available))).catch(() => {}); }, []);
  return available ? <div className="auth-alt"><span className="auth-or" aria-hidden="true">or</span><a className="button auth-alt-button" href="/api/auth/oriya/start">Sign in with Oriya</a></div> : null;
}

/**
 * After a correct password the server sends a sign-in cookie that only travels over a secure (https) connection.
 * Browsers make one exception, http://localhost, so on a network address such as http://192.168.1.20:3000 the browser
 * quietly drops it and the page bounces back to sign-in. Check the browser kept it, and say plainly what to do if not.
 */
async function confirmSignedIn() {
  const kept = await fetch("/api/auth/me", { cache: "no-store" }).catch(() => null);
  if (!kept || kept.status !== 401) return;
  const { protocol, hostname, port } = window.location;
  const local = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  if (protocol === "http:" && !local) {
    throw new Error(`Your email and password are correct, but this browser will not keep you signed in at ${hostname}, because it is not a secure (https) address. On the computer that runs Flockence, open http://localhost${port ? ":" + port : ""} instead. Phones and other computers need Flockence on an https address.`);
  }
  throw new Error("Your email and password are correct, but this browser did not keep you signed in. Check that cookies are allowed for this site, then try again.");
}

/**
 * The one layout for every sign-in, sign-up, reset and partner page (directive §35). Wide screens: the farm photograph
 * with the brand, a headline and a caption on the left, the form on warm white on the right. Phones: the photograph
 * fills the top of the screen with the logo, the page's welcome and the caption centred on it, and the form sits below
 * as a sheet. The photo and its words come from lib/auth-photo.ts. The page title is the form's h1 in both layouts.
 */
export function Shell({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  const photo = { "--auth-photo-image": AUTH_PHOTO.images.map((url) => `url("${url}")`).join(", ") } as React.CSSProperties;
  return <main id="main" tabIndex={-1} className="auth-shell">
    <aside className="auth-photo" style={photo} aria-label="Flockence">
      <div className="auth-photo-brand"><div className="brand-mark" aria-hidden="true">F</div><div><strong>Flockence</strong><span>Intelligent poultry management</span></div></div>
      <div className="auth-photo-welcome" aria-hidden="true"><p className="auth-photo-welcome-title">{title}</p><p>{subtitle}</p></div>
      <div className="auth-photo-copy"><p className="auth-photo-title">{AUTH_PHOTO.headline}</p><p>{AUTH_PHOTO.text}</p></div>
      <p className="auth-photo-caption">{AUTH_PHOTO.caption}</p>
    </aside>
    <div className="auth-panel"><section className="auth-card"><div className="auth-brand"><div className="brand-mark">F</div><div><strong>Flockence</strong><span>Intelligent poultry management</span></div></div><div className="auth-heading"><h1>{title}</h1><p>{subtitle}</p></div>{children}</section></div>
  </main>;
}

/**
 * Password box with an accessible Show/Hide control. Autofill and password managers keep working: same type, name and
 * autocomplete. Controlled (value + onChange) or, for forms read with FormData, uncontrolled (name).
 */
export function PasswordField({ label, value, onChange, name, autoComplete, minLength, maxLength, required = true, hint }: { label: string; value?: string; onChange?: (value: string) => void; name?: string; autoComplete: string; minLength?: number; maxLength?: number; required?: boolean; hint?: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  const controlled = value !== undefined ? { value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange?.(e.target.value) } : {};
  return <label>{label}<span className="auth-password"><input type={shown ? "text" : "password"} name={name} autoComplete={autoComplete} minLength={minLength} maxLength={maxLength} required={required} {...controlled} />
    <button type="button" className="auth-password-toggle" aria-pressed={shown} aria-label={shown ? "Hide password" : "Show password"} onClick={() => setShown(v => !v)}>{shown ? "Hide" : "Show"}</button></span>{hint}</label>;
}

export function Message({ error, success }: { error: string; success: string }) {
  // §49: announced to screen readers, like the other sign-in pages' messages.
  if (error) return <div className="auth-message auth-error" role="alert">{error}</div>;
  if (success) return <div className="auth-message auth-success" role="status">{success}</div>;
  return null;
}

export function LoginForm({ captchaSiteKey, captchaMode }: { captchaSiteKey: string | null; captchaMode: CaptchaMode }) {
  const captcha = useAccountCaptcha(captchaSiteKey, captchaMode, "login");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  // Two-factor sign-in: after a correct password the server may ask for a code from the authenticator app.
  const [needCode, setNeedCode] = useState(false); const [code, setCode] = useState("");
  async function submit(e: FormEvent) { e.preventDefault(); if (loading || !captcha.ready) return; setError(""); setLoading(true); try { const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, ...(needCode ? { code } : {}), captchaToken: await captcha.responseToken() }) }); const data = await r.json(); if (data.twoFactorRequired) setNeedCode(true); if (!r.ok) throw new Error(data.error || "Unable to sign in."); await confirmSignedIn(); const requested = new URLSearchParams(window.location.search).get("next") || "/"; const destination = new URL(requested, window.location.origin); window.location.assign(destination.origin === window.location.origin ? destination.href : "/"); } catch (err) { setError(err instanceof Error ? err.message : "Unable to sign in."); } finally { captcha.reset(); setLoading(false); } }
  return <Shell title="Welcome back" subtitle="Sign in to manage your flock, pens, health and finances."><form className="form" onSubmit={submit}><label>Email<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><PasswordField label="Password" autoComplete="current-password" value={password} onChange={setPassword}/>{needCode && <label>Code from your authenticator app<input value={code} onChange={e=>setCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" placeholder="123 456, or a recovery code" maxLength={32} autoFocus required/></label>}<Message error={error} success=""/>{captcha.widget}<button className="button button-primary" disabled={loading || !captcha.ready}>{loading ? "Signing in…" : "Sign in"}</button><OriyaSignIn/><div className="auth-links"><Link href="/forgot-password">Forgot password?</Link><span>·</span><Link href="/signup">Create account</Link></div></form></Shell>;
}

export function SignupForm({ captchaSiteKey, captchaMode }: { captchaSiteKey: string | null; captchaMode: CaptchaMode }) {
  const captcha = useAccountCaptcha(captchaSiteKey, captchaMode, "signup");
  const [name,setName]=useState(""); const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [confirm,setConfirm]=useState(""); const [inviteCode,setInviteCode]=useState(""); const [error,setError]=useState(""); const [loading,setLoading]=useState(false);
  // A new farm owner goes straight to Farm setup, whose first step asks what the farm raises; until they choose, they see both broilers and layers. Team members join a farm that has already chosen.
  async function submit(e:FormEvent){e.preventDefault(); if (loading || !captcha.ready) return; setError("");if(password!==confirm){setError("Passwords do not match.");return;}setLoading(true);try{const r=await fetch("/api/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ name,email,password,inviteCode, captchaToken: await captcha.responseToken() })});const data=await r.json();if(!r.ok)throw new Error(data.error||"Unable to create account.");await confirmSignedIn();window.location.href=data.user?.role==="OWNER"?"/farm-setup":"/";}catch(err){setError(err instanceof Error?err.message:"Unable to create account.");}finally{captcha.reset();setLoading(false);}}
  return <Shell title="Create your account" subtitle="Your pen configurations and operational records stay tied to your account."><form className="form" onSubmit={submit}><label>Name<input autoComplete="name" value={name} onChange={e=>setName(e.target.value)} required/></label><label>Email<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><PasswordField label="Password" autoComplete="new-password" value={password} onChange={setPassword} minLength={8} hint={<small className="password-rule">At least 8 characters, one uppercase letter, and one special character.</small>}/><PasswordField label="Confirm password" autoComplete="new-password" value={confirm} onChange={setConfirm}/><label>Farm setup or invitation code<input type="password" autoComplete="one-time-code" value={inviteCode} onChange={e=>setInviteCode(e.target.value)} placeholder="Enter the code provided by your administrator"/><small className="password-rule">In production, the initial owner uses the farm setup code. Additional staff accounts require an invitation code from the owner or administrator.</small></label><Message error={error} success=""/>{captcha.widget}<button className="button button-primary" disabled={loading || !captcha.ready}>{loading?"Creating account…":"Create account"}</button><div className="auth-links"><span>Already have an account?</span><Link href="/login">Sign in</Link></div></form></Shell>;
}

export function ForgotPasswordForm({ captchaSiteKey, captchaMode }: { captchaSiteKey: string | null; captchaMode: CaptchaMode }) {
  const captcha = useAccountCaptcha(captchaSiteKey, captchaMode, "password_reset");
  const [email,setEmail]=useState(""); const [message,setMessage]=useState(""); const [devLink,setDevLink]=useState(""); const [loading,setLoading]=useState(false); const [error,setError]=useState("");
  async function submit(e:FormEvent){e.preventDefault(); if (loading || !captcha.ready) return; setError("");setMessage("");setDevLink("");setLoading(true);try{const r=await fetch("/api/auth/forgot-password",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ email, captchaToken: await captcha.responseToken() })});const data=await r.json();if(!r.ok)throw new Error(data.error||"Unable to request a reset.");setMessage(data.message||"Check your email for a reset link.");if(data.developmentResetUrl)setDevLink(data.developmentResetUrl);}catch(err){setError(err instanceof Error?err.message:"Unable to request a reset.");}finally{captcha.reset();setLoading(false);}}
  return <Shell title="Reset your password" subtitle="Enter your email and we will send a secure reset link."><form className="form" onSubmit={submit}><label>Email<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><Message error={error} success={message}/>{devLink&&<div className="auth-message auth-dev"><strong>Local development reset link</strong><a href={devLink}>{devLink}</a></div>}{captcha.widget}<button className="button button-primary" disabled={loading || !captcha.ready}>{loading?"Sending…":"Send reset link"}</button><div className="auth-links"><Link href="/login">Back to sign in</Link></div></form></Shell>;
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [password,setPassword]=useState(""); const [confirm,setConfirm]=useState(""); const [error,setError]=useState(""); const [loading,setLoading]=useState(false);
  async function submit(e:FormEvent){e.preventDefault();setError("");if(password!==confirm){setError("Passwords do not match.");return;}setLoading(true);try{const r=await fetch("/api/auth/reset-password",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,password})});const data=await r.json();if(!r.ok)throw new Error(data.error||"Unable to reset your password.");window.location.href="/login?reset=1";}catch(err){setError(err instanceof Error?err.message:"Unable to reset your password.");}finally{setLoading(false);}}
  return <Shell title="Choose a new password" subtitle="Your reset link expires after 30 minutes."><form className="form" onSubmit={submit}><PasswordField label="New password" autoComplete="new-password" value={password} onChange={setPassword} minLength={8} hint={<small className="password-rule">At least 8 characters, one uppercase letter, and one special character.</small>}/><PasswordField label="Confirm new password" autoComplete="new-password" value={confirm} onChange={setConfirm}/><Message error={error} success=""/><button className="button button-primary" disabled={loading}>{loading?"Saving…":"Set new password"}</button></form></Shell>;
}
