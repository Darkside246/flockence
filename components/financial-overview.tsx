"use client";
import { useEffect, useState } from "react";
import { FINANCE_PERIODS, type FinanceSummary } from "@/lib/finance-overview.mjs";

type Overview = FinanceSummary & { period: string; from: string; to: string };
const fmtDay = (d: string) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).toLocaleDateString();

/**
 * Directive §46 financial overview: completed sales and recorded costs for a period, from all the records (not the
 * capped lists). A cash view: the economic result per flock (feed used, stock value, allocations) stays on Reports.
 */
export function FinancialOverview({ id, refreshKey, money }: { id: string; refreshKey?: unknown; money: (minor: number) => string }) {
  const [period, setPeriod] = useState("this-month");
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/finance-overview?period=" + encodeURIComponent(period), { cache: "no-store", signal: controller.signal })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d?.error || "Could not load the overview."); return d as Overview; })
      .then((d) => { setData(d); setError(""); })
      .catch((e) => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load the overview."); });
    return () => controller.abort();
  }, [period, refreshKey]);

  const s = data?.sales, c = data?.costs;
  const costRows: [string, number][] = c ? [["Feed bought", c.feedMinor], ["Chicks placed", c.chicksMinor], ["Bedding bought", c.beddingMinor], ["Expenses", c.expensesMinor], ["Slaughter charges", c.slaughterMinor], ["Transport (cash)", c.transportMinor]] : [];
  return <section className="section card" id={id} aria-labelledby={id + "-title"}>
    <div className="section-head"><div><h2 id={id + "-title"}>Financial overview</h2><p>{data ? `${fmtDay(data.from)} to ${fmtDay(data.to)}. ` : ""}Completed sales and recorded costs from all the farm's records, on a cash basis. The economic result per flock is on Reports.</p></div>
      <label className="finance-period">Period<select value={period} onChange={(e) => setPeriod(e.target.value)}>{FINANCE_PERIODS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></label></div>
    {error ? <p className="notice" role="alert">{error}</p> : !data || !s || !c ? <div className="empty">Working out the overview…</div> : <>
      <div className="finance-overview-grid">
        <div className="card metric"><span>Sales completed</span><strong>{money(s.totalMinor)}</strong><small>{s.count} sale{s.count === 1 ? "" : "s"} · {money(s.paidMinor)} paid{s.unpaidMinor > 0 ? ` · ${money(s.unpaidMinor)} still owed` : ""}</small></div>
        <div className="card metric"><span>Costs recorded</span><strong>{money(c.totalMinor)}</strong><small>Purchases, expenses, slaughter and transport</small></div>
        <div className="card metric"><span>{data.complete ? "Sales less costs" : "Sales less costs (incomplete)"}</span><strong>{money(data.resultMinor)}</strong><small>{data.complete ? "Cash basis, for this period" : "Some prices are missing; see below"}</small></div>
      </div>
      <div className="finance-overview-split">
        <div><h3>Sales</h3><dl className="finance-lines">
          <div><dt>Live birds</dt><dd>{money(s.liveBirdsMinor)}</dd></div>
          <div><dt>Products</dt><dd>{money(s.productsMinor)}</dd></div>
          {s.notItemisedMinor !== 0 && <div><dt>Not split by item</dt><dd>{money(s.notItemisedMinor)}</dd></div>}
          {data.openOrders.count > 0 && <div className="finance-aside"><dt>Open orders, not yet sales</dt><dd>{data.openOrders.count} · {money(data.openOrders.totalMinor)}</dd></div>}
        </dl></div>
        <div><h3>Costs</h3><dl className="finance-lines">{costRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl></div>
      </div>
      {data.household.count > 0 && <p className="muted">Household use: {data.household.count} record{data.household.count === 1 ? "" : "s"}, {money(data.household.estimatedValueMinor)} estimated value{data.household.cashReceivedMinor > 0 ? `, ${money(data.household.cashReceivedMinor)} handed over` : ""}. Not revenue, and not in the figures above.</p>}
      {data.gaps.length > 0 && <div className="notice" role="status"><strong>Missing prices make this incomplete:</strong><ul>{data.gaps.map((g) => <li key={g.key}>{g.count} {g.text}</li>)}</ul></div>}
    </>}
  </section>;
}
