import { pageActions } from "@/lib/page-actions.mjs";

/** Directive §50: the header's one primary action and optional secondary, from lib/page-actions.mjs. */
export function PageActions({ path }: { path: string }) {
  const a = pageActions(path);
  if (!a) return null;
  return <div className="ds-actions">
    {a.secondary && <a className="button" href={a.secondary[1]}>{a.secondary[0]}</a>}
    <a className="button button-primary" href={a.primary[1]}>{a.primary[0]}</a>
  </div>;
}
