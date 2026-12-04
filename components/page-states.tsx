import Link from "next/link";
import type { ReactNode } from "react";
import { settingsSectionFor, settingsSectionLabel } from "@/lib/settings-workspace.mjs";

// Directive §49: the same component system on restricted-access, not-found and error pages, and a way back to
// Settings from the administration pages that live outside it. The markup matches the design system's empty state
// (`ds-empty`), so these line up with EmptyState/ErrorState from the shared components when those land (#158).

/** "Settings › Team & permissions": the way back from an administration page to its Settings section. */
export function SettingsBackLink({ path }: { path: string }) {
  const section = settingsSectionFor(path);
  if (!section) return null;
  return <nav className="settings-back no-print" aria-label="Breadcrumb">
    <Link href={"/settings#" + section}>Settings</Link><span aria-hidden="true"> › </span><Link href={"/settings#" + section}>{settingsSectionLabel(section)}</Link>
  </nav>;
}

/** Someone without the role a page needs: what it is for, and who can help. The page and API still refuse the data. */
export function RestrictedAccess({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return <section className="card restricted-access">
    <div className="ds-empty" role="status"><strong>{title}</strong>{children && <span>{children}</span>}
      <Link className="button" href="/">Back to the farm overview</Link></div>
  </section>;
}

/** A whole page for "nothing here" and "something went wrong", without the farm navigation (it may be what failed). */
export function PageState({ kicker, title, children, actions }: { kicker: string; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return <main id="main" tabIndex={-1} className="page-state">
    <section className="card page-state-card">
      <div className="hero-kicker">{kicker}</div>
      <h1>{title}</h1>
      {children && <p>{children}</p>}
      <div className="ds-actions">{actions ?? <Link className="button button-primary" href="/">Back to the farm overview</Link>}</div>
    </section>
  </main>;
}
