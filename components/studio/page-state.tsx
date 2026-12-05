import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Directive §49: the Studio's own "not found" and "something went wrong" states, in the Studio's design system (st-*),
 * inside its shell, so a partner never lands on the farm app's pages. No technical detail is shown.
 */
export function StudioPageState({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return <section className="st-card st-page-state" role="status">
    <h1>{title}</h1>
    {children && <p>{children}</p>}
    <div className="st-page-state-actions">{actions ?? <Link className="st-btn st-btn-primary" href="/studio">Back to the overview</Link>}</div>
  </section>;
}
