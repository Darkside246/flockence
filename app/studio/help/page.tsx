"use client";

import Link from "next/link";
import { useStudio } from "@/components/studio/studio-shell";

/** How the Studio works, in plain words: where figures come from, why some are hidden, and how AI is (or isn't) used. */
export default function HelpPage() {
  const { meta } = useStudio();
  const card = (title: string, body: React.ReactNode) => <section className="st-card st-span-6"><div className="st-card-head"><div className="st-card-title"><h2>{title}</h2></div></div><div className="st-card-body" style={{ color: "var(--st-text-2)", display: "grid", gap: 8 }}>{body}</div></section>;
  return <>
    <header className="st-page-head"><div><h1>Help and Documentation</h1><p>How the AgriData Intelligence Studio works, and what its figures can and can&apos;t tell you.</p></div></header>
    <div className="st-grid">
      {card("Where the figures come from", <>
        <p>From participating farms&apos; own Flockence records, reduced to one row per flock per day (the analysis area), then added up across farms. No farm-level row ever leaves the server.</p>
        <p>The data scope in the top bar chooses which farms count: all farms (a steward&apos;s dry run, never published), the farms that agreed to share with a programme, or invented demo data.</p>
      </>)}
      {card("Why some figures are hidden", <>
        <p>A figure is shown only when at least {meta.rules.minFarms} farms contributed, no farm makes up more than {Math.round(meta.rules.dominanceShare * 100)}% of it, and the period ended at least {meta.rules.publicationDelayDays} days ago. Otherwise it&apos;s drawn as a hatched mark with the reason.</p>
        <p>When a total is shown, a second part may also be hidden, so a hidden figure can&apos;t be worked out by subtraction.</p>
      </>)}
      {card("Using it with or without AI", <>
        <p><strong>Without AI</strong> (always available): the Explorer&apos;s controls build every query, and &ldquo;Ask&rdquo; matches your words to a fixed vocabulary and says exactly what it understood.</p>
        <p><strong>With AI</strong> ({meta.ai.available ? "switched on here" : "switched off here"}): only your question and the list of measures go to the AI, which fills in the same controls. It never sees figures, never writes database queries, and anything it returns is checked like any other query. A server sets <span className="st-mono">STUDIO_AI=on</span> to allow it.</p>
      </>)}
      {card("Reading the charts", <>
        <p>Every chart has a table view, a definition, and a CSV download of published figures only. Charts can be read from the keyboard: focus a chart and use the arrow keys.</p>
        <p>Dashed lines are comparisons. Recorded figures are marked FACT; ratios built from two published figures are CALCULATED. Nothing here is a forecast.</p>
      </>)}
      {card("Dashboards", <>
        <p>A dashboard keeps queries and layout only. Every figure is checked again each time it&apos;s shown, so a shared layout never grants access to data.</p>
        <p><Link href="/studio/builder" style={{ textDecoration: "underline" }}>Open My Dashboards</Link></p>
      </>)}
      {card("Who can use the Studio", <>
        <p>Today: Flockence data stewards. Partner and Government sign-in arrive with partner accounts, which need the owner&apos;s approval for a database change.</p>
        <p>Methodology version <span className="st-mono">v{meta.methodologyVersion}</span>.</p>
      </>)}
    </div>
  </>;
}
