"use client";

import { useEffect, useMemo, useState } from "react";
import { tabListKeys } from "@/lib/tab-keys.mjs";
import { Nav } from "@/components/nav";
import { useSession } from "@/components/auth-gate";
import { PerformanceCharts } from "@/components/performance-charts";
import { IntelligenceNav } from "@/components/intelligence-operations";
import { performanceViewForHash } from "@/lib/intelligence-operations.mjs";
import { FarmPerformanceIntel } from "@/components/farm-performance-intel";
import { FlockCycles } from "@/components/flock-cycles";
import { ClimateHistory } from "@/components/climate-history";

type Broiler = {
  id: string; name: string; liveBirds: number | null; mortalityPercent: number | null;
  latestLiveWeightKg: number | null; targetLiveWeightKg: number | null; weightGapKg: number | null;
  intervalFcr: number | null; dressingYieldPercent: number | null; expectedHarvestDate: string | null;
  daysToHarvest: number | null; feedUsed7dKg: number; feedCost7dMinor: number; signals: string[];
};
type Layer = {
  id: string; name: string; liveHens: number | null;
  sevenDay: {
    eggs: number; saleableEggs: number; henDayProduction: number | null; saleableRate: number | null;
    feedKg: number; feedKgPerDozen: number | null; feedCostPerDozenMinor: number | null;
    eggsPerHen: number | null; withdrawalBlockedCollections: number; collectionCoverage: number;
  };
  signals: string[];
};
type Performance = {
  asOf: string;
  farm: { activeBroilerFlocks: number; activeLayerFlocks: number; liveBroilers: number; liveLayerHens: number };
  broilers: Broiler[]; layers: Layer[];
  dataQuality: { note: string };
};

const money = (minor: number | null) => minor == null ? "—" : new Intl.NumberFormat("en-BB", { style: "currency", currency: "BBD" }).format(minor / 100);
const signalLabel = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/(^| )\w/g, (m) => m.toUpperCase());

async function json(response: Response) {
  const body = await response.text();
  const data = body ? JSON.parse(body) : null;
  if (!response.ok) throw new Error(data?.error || "Performance data could not be loaded.");
  return data;
}

export default function PerformancePage() {
  const [data, setData] = useState<Performance | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"broilers" | "layers">("broilers");

  useEffect(() => {
    fetch("/api/performance/summary", { cache: "no-store" })
      .then(json)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load performance."));
  }, []);
  // §47: #broilers and #layers open the matching production view, from the sub-navigation or a shared link.
  useEffect(() => {
    const pick = () => { setView(performanceViewForHash(window.location.hash)); document.getElementById("production")?.scrollIntoView({ block: "start" }); };
    if (window.location.hash) pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, []);
  const choose = (next: "broilers" | "layers") => { setView(next); history.replaceState(null, "", "#" + next); };
  // A farm with one kind of production sees only that view, with no switch (owner, 4 Dec 2026). Unknown shows both.
  const session = useSession();
  const only = session?.production && session.production.broilers !== session.production.layers ? (session.production.layers ? "layers" : "broilers") : null;
  useEffect(() => { if (only) setView(only); }, [only]);
  // Owner, 4 Dec 2026: flip the same figures into charts here instead of adding pages. Remembered per person, this device.
  const modeKey = `flockence.performance.mode.${session?.id ?? "me"}`;
  const [mode, setMode] = useState<"numbers" | "charts">("numbers");
  useEffect(() => { try { if (window.localStorage.getItem(modeKey) === "charts") setMode("charts"); } catch { /* not remembered */ } }, [modeKey]);
  const chooseMode = (m: "numbers" | "charts") => { setMode(m); try { window.localStorage.setItem(modeKey, m); } catch { /* not remembered */ } };

  const alerts = useMemo(() => [
    ...(data?.broilers.flatMap((row) => row.signals.map((signal) => ({ flock: row.name, signal, type: "Broiler" }))) ?? []),
    ...(data?.layers.flatMap((row) => row.signals.map((signal) => ({ flock: row.name, signal, type: "Layer" }))) ?? []),
  ], [data]);

  return <div className="shell">
    <header className="topbar"><div className="brand"><div><h1>Performance</h1><p>Actual flock performance from the records already entered in Flockence. Broilers and layers use different performance logic. Missing measurements stay visible instead of becoming invented estimates.</p></div></div></header>
    <Nav/>
    <main id="main" tabIndex={-1} className="main">
      <IntelligenceNav />
      <div className="ds-actions performance-mode">
        <div className="segmented" role="group" aria-label="Show performance as">
          <button type="button" aria-pressed={mode === "numbers"} className={mode === "numbers" ? "selected" : ""} onClick={() => chooseMode("numbers")}>Numbers</button>
          <button type="button" aria-pressed={mode === "charts"} className={mode === "charts" ? "selected" : ""} onClick={() => chooseMode("charts")}>Charts</button>
        </div>
      </div>
      {mode === "charts" ? <PerformanceCharts /> : <>

      {error && <section className="section card" role="alert"><strong>Performance data unavailable</strong><p>{error}</p></section>}

      <FarmPerformanceIntel />
      <FlockCycles />
      <ClimateHistory />
      <section className="section dashboard-grid">
        <div className="card metric-card"><div className="metric-label">Live broilers</div><div className="metric-value">{data?.farm.liveBroilers.toLocaleString() ?? "—"}</div><div className="metric-foot">{data?.farm.activeBroilerFlocks ?? "—"} active broiler flocks</div></div>
        <div className="card metric-card"><div className="metric-label">Live layer hens</div><div className="metric-value">{data?.farm.liveLayerHens.toLocaleString() ?? "—"}</div><div className="metric-foot">{data?.farm.activeLayerFlocks ?? "—"} active layer flocks</div></div>
        <div className="card metric-card"><div className="metric-label">Open signals</div><div className="metric-value">{alerts.length}</div><div className="metric-foot">calculated from actual records</div></div>
        <div className="card metric-card"><div className="metric-label">As of</div><div className="metric-value" style={{fontSize: 24}}>{data ? new Date(data.asOf).toLocaleDateString("en-BB") : "—"}</div><div className="metric-foot">seven-day layer metrics and current broiler signals</div></div>
      </section>

      <section className="section card" id="production">
        <div className="section-head">
          <div><div className="hero-kicker">Production selector</div><h3>Choose the production system</h3><p>The metrics below change with the production model. No broiler harvest assumptions are applied to layers.</p></div>
          {!only && <div className="segmented" role="tablist" aria-label="Production system" onKeyDown={tabListKeys}>
            <button type="button" role="tab" aria-selected={view === "broilers"} className={view === "broilers" ? "selected" : ""} onClick={() => choose("broilers")}>Broilers</button>
            <button type="button" role="tab" aria-selected={view === "layers"} className={view === "layers" ? "selected" : ""} onClick={() => choose("layers")}>Layers</button>
          </div>}
        </div>

        {view === "broilers" ? <div className="list">
          {data?.broilers.length ? data.broilers.map((row) => <article className="card" key={row.id}>
            <div className="section-head"><div><strong>{row.name}</strong><p>{row.liveBirds==null?"Live birds not known (check the flock's records)":`${row.liveBirds.toLocaleString()} live birds`} · {row.expectedHarvestDate ? "harvest target " + new Date(row.expectedHarvestDate).toLocaleDateString("en-BB") : "no harvest date recorded"}</p></div><span className={row.signals.length ? "badge badge-danger" : "badge"}>{row.signals.length ? row.signals.length + " SIGNALS" : "ON TRACK"}</span></div>
            <div className="stats">
              <div><span>Mortality</span><strong>{row.mortalityPercent == null ? "—" : row.mortalityPercent.toFixed(1) + "%"}</strong></div>
              <div><span>Latest live weight</span><strong>{row.latestLiveWeightKg == null ? "—" : row.latestLiveWeightKg.toFixed(2) + " kg"}</strong></div>
              <div><span>Interval FCR</span><strong>{row.intervalFcr == null ? "—" : row.intervalFcr.toFixed(2)}</strong></div>
              <div><span>Dressing yield</span><strong>{row.dressingYieldPercent == null ? "—" : row.dressingYieldPercent.toFixed(1) + "%"}</strong></div>
            </div>
            <div className="stats perf-stats-2">
              <div><span>7-day feed</span><strong>{row.feedUsed7dKg.toFixed(1)} kg</strong></div>
              <div><span>7-day feed cost</span><strong>{money(row.feedCost7dMinor)}</strong></div>
              <div><span>Weight gap</span><strong>{row.weightGapKg == null ? "—" : (row.weightGapKg > 0 ? "+" : "") + row.weightGapKg.toFixed(2) + " kg"}</strong></div>
              <div><span>Harvest window</span><strong>{row.daysToHarvest == null ? "—" : row.daysToHarvest === 0 ? "Today" : row.daysToHarvest + " days"}</strong></div>
            </div>
            {row.signals.length > 0 && <div className="flow" style={{marginTop:12}}>{row.signals.map(signal => <span key={signal}>{signalLabel(signal)}</span>)}</div>}
          </article>) : <div className="card empty"><strong>No active broiler flock performance yet.</strong><span>Record a flock, daily checks, feed usage and live weights to activate these calculations.</span></div>}
        </div> : <div className="list">
          {data?.layers.length ? data.layers.map((row) => <article className="card" key={row.id}>
            <div className="section-head"><div><strong>{row.name}</strong><p>{row.liveHens==null?"Live hens not known (check the flock's records)":`${row.liveHens.toLocaleString()} live hens`} · seven-day production view</p></div><span className={row.signals.length ? "badge badge-danger" : "badge"}>{row.signals.length ? row.signals.length + " SIGNALS" : "ON TRACK"}</span></div>
            <div className="stats">
              <div><span>Eggs collected</span><strong>{row.sevenDay.eggs.toLocaleString()}</strong></div>
              <div><span>Hen-day production</span><strong>{row.sevenDay.henDayProduction == null ? "—" : row.sevenDay.henDayProduction.toFixed(1) + "%"}</strong></div>
              <div><span>Saleable rate</span><strong>{row.sevenDay.saleableRate == null ? "—" : row.sevenDay.saleableRate.toFixed(1) + "%"}</strong></div>
              <div><span>Collection coverage</span><strong>{(row.sevenDay.collectionCoverage * 100).toFixed(0)}%</strong></div>
            </div>
            <div className="stats perf-stats-2">
              <div><span>Feed used</span><strong>{row.sevenDay.feedKg.toFixed(1)} kg</strong></div>
              <div><span>Feed / dozen</span><strong>{row.sevenDay.feedKgPerDozen == null ? "—" : row.sevenDay.feedKgPerDozen.toFixed(2) + " kg"}</strong></div>
              <div><span>Feed cost / dozen</span><strong>{money(row.sevenDay.feedCostPerDozenMinor)}</strong></div>
              <div><span>Withdrawal holds</span><strong>{row.sevenDay.withdrawalBlockedCollections}</strong></div>
            </div>
            {row.signals.length > 0 && <div className="flow" style={{marginTop:12}}>{row.signals.map(signal => <span key={signal}>{signalLabel(signal)}</span>)}</div>}
          </article>) : <div className="card empty"><strong>No active layer flock performance yet.</strong><span>Record layer production stages and daily egg collections to activate these metrics.</span></div>}
        </div>}
      </section>

      <section className="section card">
        <div className="section-head"><div><div className="hero-kicker">Operator alerts</div><h3>What deserves attention?</h3><p>These are prompts for investigation, not automatic diagnoses or forced decisions.</p></div><span className="badge">{alerts.length} OPEN</span></div>
        {alerts.length ? <div className="list">{alerts.slice(0, 20).map((item, index) => <div className="row" key={item.flock + "-" + item.signal + "-" + index}><div><strong>{item.flock}</strong><span>{item.type} · {signalLabel(item.signal)}</span></div><a className="button" href={item.type === "Layer" ? "/layers" : "/operations"}>Open</a></div>)}</div> : <div className="empty"><strong>No calculated warnings.</strong><span>Continue the normal daily round and keep measurements current.</span></div>}
      </section>

      <section className="section ops-note"><h3>Data quality rule</h3><p>{data?.dataQuality.note ?? "Performance uses recorded data only."}</p></section>
      </>}
    </main>
  </div>;
}
