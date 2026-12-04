// Directive §49, second slice: every sign-in and sign-up page uses the one auth layout with messages that screen readers
// announce, and the platform console uses the design system's table and empty state. Access is not changed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the auth layout is written once: every sign-in, sign-up and partner page uses Shell", () => {
  assert.equal((read("components/auth-form.tsx").match(/className="auth-shell"/g) || []).length, 1, "Shell is the only auth-shell");
  for (const path of ["components/free-signup-form.tsx", "app/signup/team/page.tsx", "components/partner-forms.tsx"]) {
    const source = read(path);
    assert.match(source, /<Shell /, path);
    assert.doesNotMatch(source, /className="auth-shell"|className="auth-card"/, path + " copies the layout by hand");
  }
  for (const path of ["app/login/page.tsx", "app/forgot-password/page.tsx", "app/reset-password/page.tsx", "app/signup/invited/page.tsx"]) {
    assert.match(read(path), /from "@\/components\/auth-form"/, path);
  }
});

test("sign-in messages are announced: errors as alerts, confirmations as status", () => {
  const auth = read("components/auth-form.tsx");
  assert.match(auth, /className="auth-message auth-error" role="alert"/);
  assert.match(auth, /className="auth-message auth-success" role="status"/);
  for (const path of ["components/free-signup-form.tsx", "app/signup/team/page.tsx"]) assert.match(read(path), /auth-error" role="alert"/, path);
});

test("captcha, password rules and sign-in flow are untouched", () => {
  const free = read("components/free-signup-form.tsx");
  assert.match(free, /captcha\.widget/);
  assert.match(free, /<PasswordField label="Password" autoComplete="new-password" minLength=\{8\} maxLength=\{128\}/);
  const team = read("app/signup/team/page.tsx");
  assert.match(team, /<PasswordField label="Password" name="password" autoComplete="new-password" minLength=\{8\} maxLength=\{128\} \/>/);
  assert.match(team, /<PasswordField label="Confirm password" name="confirm" autoComplete="new-password" minLength=\{8\} maxLength=\{128\} \/>/);
  // PasswordField is required unless told otherwise, so the team page's fields stay required.
  assert.match(read("components/auth-form.tsx"), /required = true/);
  assert.match(read("components/auth-form.tsx"), /await confirmSignedIn\(\)/);
});

test("the platform console uses the design system's table and empty state, and stays hidden from everyone else", () => {
  const platform = read("app/platform/page.tsx");
  assert.match(platform, /if \(!\(await platformAdministrator\(request\)\)\) notFound\(\);/, "access unchanged");
  assert.match(platform, /<div className="ds-table-wrap"><table className="ds-table">/);
  assert.match(platform, /className="ds-empty"/);
  assert.doesNotMatch(platform, /className="(data-table|table-scroll|empty)"/);
  const headers = platform.match(/<thead>[^]*?<\/thead>/)[0];
  assert.equal((headers.match(/<th /g) || []).length, (headers.match(/scope="col"/g) || []).length, "every column header has a scope");
});
