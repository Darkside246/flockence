"use client";

import { useState } from "react";
import { tabListKeys } from "@/lib/tab-keys.mjs";
import { Nav } from "@/components/nav";
import { SettingsBackLink } from "@/components/page-states";
import { DataTable, EmptyState, ErrorState, FormField, PageHeader, type Column } from "@/components/ds";
import { themes, DEFAULT_THEME } from "@/lib/theme-registry";

// Directive §49–§54: the internal design-system page is a live reference. Everything on it is rendered with the real
// shared parts (components/ds and the ds-* classes), so it shows what pages actually look like in the current theme.
// The figures are examples and are labelled as such; nothing here reads or writes farm records.

type Row = { flock: string; house: string; birds: number | null; mortality: number | null };
const rows: Row[] = [
  { flock: "Batch 09", house: "House 1", birds: 288, mortality: 1.4 },
  { flock: "Batch 10", house: "House 2", birds: 294, mortality: null },
  { flock: "Layers 2026", house: "Layer house", birds: 150, mortality: 3.9 },
];
const columns: Column<Row>[] = [
  { key: "flock", header: "Flock", cell: (r) => r.flock, rowHeader: true, sortValue: (r) => r.flock },
  { key: "house", header: "House", cell: (r) => r.house },
  { key: "birds", header: "Live birds", cell: (r) => r.birds?.toLocaleString(), numeric: true, sortValue: (r) => r.birds },
  { key: "mortality", header: "Mortality %", cell: (r) => r.mortality == null ? null : r.mortality.toFixed(1), numeric: true, sortValue: (r) => r.mortality },
];

const tokens = [
  ["--ds-surface", "Card and panel surface"], ["--ds-surface-2", "Raised or striped surface"], ["--ds-text", "Body text"],
  ["--ds-text-2", "Secondary text"], ["--ds-border", "Dividers and card edges"], ["--ds-accent", "Primary actions and current place"],
  ["--ds-success", "Good or within range"], ["--ds-warning", "Needs a look"], ["--ds-danger", "Act now or failed"], ["--ds-info", "Information"],
] as const;

export default function DesignSystemPage() {
  const [tab, setTab] = useState("records");
  const [weight, setWeight] = useState("");
  const weightError = weight !== "" && !(Number(weight) > 0) ? "Enter a weight above 0." : undefined;

  return <div className="shell">
    <header className="topbar"><div className="brand"><div><h1>Design system</h1><p>The shared page parts every Flockence page is built from, shown live in your current theme.</p></div></div></header>
    <Nav />
    <main id="main" tabIndex={-1} className="main ds-stack">
      <SettingsBackLink path="/design-system" />
      <p className="ds-field-hint">Example figures only. Nothing on this page reads or changes farm records.</p>

      <section className="ds-card"><div className="ds-card-head"><h2>Page header and actions</h2><p>One title, a short description, one primary action</p></div>
        <div className="ds-card-body">
          <PageHeader level={2} title="Flocks" description="Active flocks and their latest records."
            actions={<div className="ds-actions"><button type="button" className="button">Export</button><button type="button" className="button button-primary">New flock</button></div>} />
          <div className="ds-actions"><button type="button" className="button button-primary">Primary</button><button type="button" className="button">Secondary</button><button type="button" className="button ds-btn-ghost">Ghost</button><button type="button" className="button ds-btn-sm">Small</button><button type="button" className="button" disabled>Disabled</button></div>
        </div></section>

      <section aria-labelledby="ds-kpis"><h2 id="ds-kpis" className="ds-section-title">Key figures</h2>
        <div className="ds-kpis">
          <div className="ds-kpi"><span className="ds-kpi-label">Live birds</span><span className="ds-kpi-value">732</span><span className="ds-kpi-note">3 active flocks</span></div>
          <div className="ds-kpi"><span className="ds-kpi-label">Feed in store</span><span className="ds-kpi-value">10,412 kg</span><span className="ds-kpi-note">Bought − put out + taken back</span></div>
          <div className="ds-kpi"><span className="ds-kpi-label">Hen-day production</span><span className="ds-kpi-value">89.5%</span><span className="ds-kpi-note up">+1.2 points on last week</span></div>
          <div className="ds-kpi"><span className="ds-kpi-label">Mortality</span><span className="ds-kpi-value">3.9%</span><span className="ds-kpi-note down">Above the 3% target</span></div>
        </div></section>

      <div className="ds-split">
        <section className="ds-card"><div className="ds-card-head"><h2>Tabs, table and status</h2></div>
          <div className="ds-card-body">
            <div className="ds-tabs" role="tablist" aria-label="Example tabs" onKeyDown={tabListKeys}>
              {[["records", "Records"], ["history", "History"]].map(([id, label]) => <button key={id} type="button" role="tab" className="ds-tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
            </div>
            {tab === "records"
              ? <DataTable caption="Active flocks (example)" columns={columns} rows={rows} rowKey={(r) => r.flock} />
              : <EmptyState title="No history yet">Past flocks appear here once a flock is closed.</EmptyState>}
            <div className="ds-actions" style={{ marginTop: "var(--space-3)" }}>
              <span className="ds-chip ok">Within range</span><span className="ds-chip warn">Needs a look</span><span className="ds-chip danger">Act now</span><span className="ds-chip info">Information</span><span className="ds-chip">Not set up</span>
            </div>
          </div></section>

        <section className="ds-card"><div className="ds-card-head"><h2>Form fields</h2></div>
          <form className="ds-card-body" onSubmit={(e) => e.preventDefault()}>
            <div className="ds-form-grid">
              <FormField label="Average weight" unit="kg" hint="From today's sample weighing." error={weightError} required>
                <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
              </FormField>
              <FormField label="House"><select defaultValue="House 1"><option>House 1</option><option>House 2</option></select></FormField>
            </div>
            <div className="ds-form-actions"><button type="button" className="button">Cancel</button><button type="submit" className="button button-primary">Save</button></div>
          </form></section>
      </div>

      <div className="ds-split">
        <section className="ds-card"><div className="ds-card-head"><h2>Empty, error and loading</h2></div>
          <div className="ds-card-body ds-stack">
            <EmptyState title="No egg collections today">Record today's collection to see the laying rate.</EmptyState>
            <ErrorState onRetry={() => undefined}>The connection dropped. Anything already saved is kept.</ErrorState>
            <div aria-hidden="true" className="ds-stack"><span className="ds-skeleton" /><span className="ds-skeleton" style={{ width: "70%" }} /></div>
          </div></section>

        <section className="ds-card"><div className="ds-card-head"><h2>Colour roles</h2><p>Set by the theme; pages use roles, never colours</p></div>
          <div className="ds-card-body"><dl className="ds-token-list">
            {tokens.map(([name, use]) => <div key={name}><dt><span className="ds-swatch" style={{ background: `var(${name})` }} aria-hidden="true" /><code>{name}</code></dt><dd>{use}</dd></div>)}
          </dl></div></section>
      </div>

      <section className="ds-card"><div className="ds-card-head"><h2>Themes</h2><p>Choose one under Settings › Appearance</p></div>
        <div className="ds-card-body"><dl className="ds-data">
          {themes.map((t) => <div key={t.id}><dt>{t.name}{t.id === DEFAULT_THEME ? " (default)" : ""}{t.premium ? " · Premium" : ""}</dt><dd className="ds-theme-desc">{t.description}</dd></div>)}
        </dl></div></section>
    </main>
  </div>;
}
