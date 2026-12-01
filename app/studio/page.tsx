"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";
import { ChartWidget, KpiCard } from "@/components/studio/widget";
import { DemoBanner, ScopeNote } from "@/components/studio/page-parts";
import { ExportMenu, type ExportItem } from "@/components/studio/export-menu";
import type { Query } from "@/lib/studio-rules.mjs";

const PERIODS = [["published_12m", "12 months"], ["published_24m", "24 months"], ["previous_year", "Previous year"]] as const;
const PRODUCTION = [["", "All"], ["Broiler", "Broilers"], ["Layer", "Layers"]] as const;

/**
 * The default Government and industry overview. Every number is a participants' figure that passed the publishing rules
 * (or the demo scope, labelled). Choosing a parish on the map filters every other card on the page.
 */
export default function StudioOverview() {
  const { meta } = useStudio();
  const [periodName, setPeriodName] = useState<(typeof PERIODS)[number][0]>("published_12m");
  const [production, setProduction] = useState("");
  const [parish, setParish] = useState<string | null>(null);
  const [compare, setCompare] = useState(true);
  const period = meta.presets[periodName];

  const filters = useMemo<Query["filters"]>(() => ({ ...(production ? { production: [production] } : {}), ...(parish ? { parish: [parish] } : {}) }), [production, parish]);
  const mapFilters = useMemo<Query["filters"]>(() => (production ? { production: [production] } : {}), [production]);
  const q = (measure: string, over: Partial<Query> = {}): Query => ({ measure, period, grain: "month", groupBy: null, filters, compare: null, ...over });
  // Everything on the page, for the whole-page export and report (the headline totals first, then each chart).
  const exportItems: ExportItem[] = [
    ...["live_birds", "losses", "mortality_rate", "feed_kg", "slaughtered"].map((m) => ({ id: "kpi-" + m, title: meta.measures.find((x) => x.id === m)?.name + " (period total)", query: q(m, { grain: "none", compare: "previous_period" }) })),
    { id: "trend", title: "Live birds on participating farms", query: q("live_birds", { compare: compare ? "previous_year" : null }) },
    { id: "parish", title: "Live birds by parish", query: q("live_birds", { grain: "none", groupBy: "parish", filters: mapFilters }) },
    { id: "feed", title: "Feed put out", query: q("feed_kg", { compare: compare ? "previous_year" : null }) },
    { id: "feedbird", title: "Feed per bird per day", query: q("feed_per_bird", { groupBy: "production" }) },
    { id: "split", title: "Flock by production type", query: q("live_birds", { grain: "none", groupBy: "production" }) },
    { id: "losses", title: "Bird losses", query: q("losses") },
    { id: "slaughter", title: "Birds slaughtered", query: q("slaughtered", { grain: "quarter" }) },
  ];

  return <>
    <header className="st-page-head">
      <div>
        <h1>Poultry industry overview</h1>
        <p>Participating farms&apos; recorded figures, published only when they pass the disclosure rules.</p>
        <div className="st-page-meta">
          <span className="st-badge">Participants only</span>
          <span>{period.from} to {period.to}</span>
          <span aria-hidden="true">·</span><ScopeNote />
        </div>
      </div>
      <div className="st-page-actions">
        <div className="st-seg" role="group" aria-label="Reporting period">
          {PERIODS.map(([id, label]) => <button key={id} type="button" aria-pressed={periodName === id} onClick={() => setPeriodName(id)}>{label}</button>)}
        </div>
        <div className="st-seg" role="group" aria-label="Production type">
          {PRODUCTION.map(([id, label]) => <button key={id} type="button" aria-pressed={production === id} onClick={() => setProduction(id)}>{label}</button>)}
        </div>
        <button type="button" className="st-btn" aria-pressed={compare} onClick={() => setCompare((c) => !c)} style={compare ? { borderColor: "var(--st-brand)" } : undefined}><Icon name="compare" />{compare ? "Comparing last year" : "Compare"}</button>
        <ExportMenu items={exportItems} title="Poultry industry overview" source="items" />
        <Link className="st-btn st-btn-primary" href="/studio/builder?template=overview"><Icon name="edit" />Customise</Link>
      </div>
    </header>

    <DemoBanner />
    {(parish || production) && <div className="st-chips" style={{ marginBottom: 20 }} aria-label="Active filters">
      <span style={{ color: "var(--st-muted)", fontSize: 12 }}>Filtered to</span>
      {production && <span className="st-chip is-brand">{production === "Broiler" ? "Broilers" : "Layers"}<button type="button" aria-label="Remove the production filter" onClick={() => setProduction("")}><Icon name="close" /></button></span>}
      {parish && <span className="st-chip is-brand">{parish}<button type="button" aria-label={`Remove the ${parish} filter`} onClick={() => setParish(null)}><Icon name="close" /></button></span>}
      <button type="button" className="st-btn st-btn-ghost st-btn-sm" onClick={() => { setParish(null); setProduction(""); }}>Clear all</button>
    </div>}

    <div className="st-kpis">
      <KpiCard measureId="live_birds" icon="population" period={period} filters={filters} />
      <KpiCard measureId="losses" icon="warning" period={period} filters={filters} />
      <KpiCard measureId="mortality_rate" icon="chart" period={period} filters={filters} />
      <KpiCard measureId="feed_kg" icon="feed" period={period} filters={filters} />
      <KpiCard measureId="slaughtered" icon="slaughter" period={period} filters={filters} />
    </div>

    <div className="st-grid">
      <ChartWidget className="st-span-8" title="Live birds on participating farms" subtitle={`Monthly average · birds${compare ? " · dashed: same months a year earlier" : ""}`} query={q("live_birds", { compare: compare ? "previous_year" : null })} chart="area" height={420} />
      <ChartWidget className="st-span-4" title="Live birds by parish" subtitle="Average over the period · select a parish to filter" query={q("live_birds", { grain: "none", groupBy: "parish", filters: mapFilters })} chart="map" onSelect={setParish} selected={parish} />
    </div>
    <div className="st-grid">
      <ChartWidget className="st-span-6" title="Feed put out" subtitle={`kg per month${compare ? " · grey: a year earlier" : ""}`} query={q("feed_kg", { compare: compare ? "previous_year" : null })} chart="bar" height={280} />
      <ChartWidget className="st-span-6" title="Feed per bird per day" subtitle="g · bird-weighted · by production type" query={q("feed_per_bird", { groupBy: "production" })} chart="line" height={280} />
    </div>
    <div className="st-grid">
      <ChartWidget className="st-span-4" title="Flock by production type" subtitle="Share of live birds over the period" query={q("live_birds", { grain: "none", groupBy: "production" })} chart="donut" height={240} />
      <ChartWidget className="st-span-4" title="Bird losses" subtitle="Birds per month" query={q("losses")} chart="bar" height={240} />
      <ChartWidget className="st-span-4" title="Birds slaughtered" subtitle="Birds per quarter" query={q("slaughtered", { grain: "quarter" })} chart="bar" height={240} />
    </div>
  </>;
}
