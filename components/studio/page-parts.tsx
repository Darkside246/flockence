"use client";

import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";

/** Shown on every page while the demo scope is chosen: the figures are invented. */
export function DemoBanner() {
  const { demo, setScope } = useStudio();
  if (!demo) return null;
  return <div className="st-alert is-demo st-banner" role="status">
    <Icon name="warning" />
    <span><strong>Demo data.</strong> Every figure on this page is invented for demonstration and is not a real statistic. It still passes the same publishing rules, so you can see how hidden figures look.</span>
    <button type="button" className="st-btn st-btn-sm" style={{ marginLeft: "auto" }} onClick={() => setScope("INTERNAL")}>Use real data</button>
  </div>;
}

/** A small explanation of what the current scope means. */
export function ScopeNote() {
  const { scope, meta } = useStudio();
  const s = meta.scopes.find((x) => x.id === scope);
  if (scope === "INTERNAL") return <span>All farms on Flockence (a steward's dry run: figures still pass the publishing rules and are never published from here)</span>;
  if (scope === "DEMO") return <span>Invented demo data</span>;
  return <span>Farms that agreed to share with <strong>{s?.name}</strong></span>;
}
