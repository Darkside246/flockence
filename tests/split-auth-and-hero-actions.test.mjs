// Directive §35 (split-screen sign-in) and the owner's request of 4 Dec 2026 that the dashboard quick actions be
// "inline, symmetrical and uniform, even when the words are longer". Sign-in actions and security are unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("quick actions are one even grid: equal columns that divide six evenly, labels wrap inside the button", () => {
  const css = read("app/styles/dashboard.css");
  assert.match(css, /\.cx-hero-body \{ container: hero-body \/ inline-size; \}/);
  assert.match(css, /\.cx-hero-actions \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(css, /@container hero-body \(min-width: 500px\) \{[^}]*repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /@container hero-body \(min-width: 940px\) \{[^}]*repeat\(6, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.cx-action \{[^}]*width: 100%; min-width: 0; min-height: 44px;/);
  assert.match(css, /\.cx-action > span:not\(\.cx-action-icon\) \{ min-width: 0; overflow-wrap: anywhere;/);
  const quick = read("app/page.tsx").match(/const quick=\[([^]*?)\] as const;/)[1];
  assert.equal((quick.match(/^\s*\["/gm) || []).length, 6, "six actions, so 2, 3 or 6 columns leave no half-empty row");
  // Without layers, two layer actions drop out: four buttons get 2 x 2 or one row of four, still even.
  assert.match(css, /\.cx-hero-actions\[data-count="4"\] \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/);
});

test("sign-in is a split screen: licensed farm photo with brand and copy, the form on its own panel", () => {
  const auth = read("components/auth-form.tsx");
  assert.match(auth, /<aside className="auth-photo" style=\{photo\} aria-label="Flockence">/);
  assert.match(auth, /AUTH_PHOTO\.headline/);
  const photo = read("lib/auth-photo.ts");
  assert.match(photo, /images: \["\/brand\/hen-dusk\.jpg", "\/brand\/hen-chicks\.jpg"\]/, "owner's photo first, licensed stock fallback");
  assert.match(auth, /<div className="auth-photo-welcome" aria-hidden="true">/, "phones: welcome on the photo, the h1 stays in the form");
  assert.match(auth, /<div className="auth-panel"><section className="auth-card">/);
  const css = read("app/auth.css");
  assert.match(css, /grid-template-columns:minmax\(0,54fr\) minmax\(0,46fr\)/);
  assert.match(css, /background-image:var\(--auth-photo-image\)/);
  assert.match(read("public/brand/CREDITS.md"), /hen-chicks\.jpg/, "the fallback photo is credited and licensed");
  assert.match(css, /@media \(max-width:860px\)\{[^]*grid-template-rows:minmax\(42dvh,1fr\) auto/, "phones: the photo fills the top, the form is a sheet below");
  assert.match(css, /\.auth-panel \.auth-heading\{position:absolute;width:1px;height:1px/, "the h1 is visually hidden, not removed");
});

test("Sign in with Oriya keeps its rule (only when the server is linked) and sits right under Sign in", () => {
  const auth = read("components/auth-form.tsx");
  assert.match(auth, /return available \? <div className="auth-alt">/);
  assert.match(auth, /Sign in"\}<\/button><OriyaSignIn\/><div className="auth-links">/);
});

test("password show/hide is a labelled toggle; autofill, captcha, two-factor and the sign-in check are unchanged", () => {
  const auth = read("components/auth-form.tsx");
  assert.match(auth, /aria-pressed=\{shown\} aria-label=\{shown \? "Hide password" : "Show password"\}/);
  assert.match(auth, /<PasswordField label="Password" autoComplete="current-password"/);
  assert.match(auth, /type=\{shown \? "text" : "password"\}/);
  assert.match(auth, /\{captcha\.widget\}/);
  assert.match(auth, /Code from your authenticator app/);
  assert.match(auth, /await confirmSignedIn\(\)/);
});
