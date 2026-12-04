"use client";
import { BROILER_OPERATIONS, broilerHarvestHistory, type HarvestEvent } from "@/lib/broiler-operations.mjs";

/** Directive §43: the broiler operations, each linking to the Farm operations tab and section that already does it. */
export function BroilerOpsNav({ tab }: { tab: string }) {
  return <nav className="layer-ops-nav" aria-label="Broiler operations">
    {BROILER_OPERATIONS.map((op) => <a key={op.key} href={op.href} aria-current={op.tab === tab && op.href === "#" + tab ? "page" : undefined}>{op.label}</a>)}
  </nav>;
}

const fmtDate = (value: string) => value ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10))).toLocaleDateString() : "—";
const fmtKg = (total: number, missing: number, harvests: number) =>
  missing === harvests ? "Not recorded" : total.toLocaleString(undefined, { maximumFractionDigits: 1 }) + " kg" + (missing > 0 ? ` (${missing} of ${harvests} not recorded)` : "");

/** Directive §43 "relevant production history": each broiler flock's harvests, from the slaughter records. Read-only. */
export function BroilerHistory({ id, events }: { id: string; events: HarvestEvent[] }) {
  const rows = broilerHarvestHistory(events);
  return <section className="section card" id={id} aria-labelledby={id + "-title"}>
    <div className="section-head"><div><div className="hero-kicker">Production history</div><h3 id={id + "-title"}>Harvests by flock</h3><p>From the slaughter records above. Weights are what was recorded; a harvest without a weight is counted, not estimated.</p></div><span className="badge">{rows.length} FLOCK{rows.length === 1 ? "" : "S"}</span></div>
    {rows.length === 0 ? <div className="ds-empty">No harvests recorded yet. Each saved slaughter record appears here.</div> : <div className="ds-table-wrap"><table className="ds-table broiler-history">
      <thead><tr><th scope="col">Flock</th><th scope="col" className="num">Sent</th><th scope="col" className="num">Slaughtered</th><th scope="col" className="num">Condemned</th><th scope="col" className="num">Dead on arrival</th><th scope="col" className="num">Rejected</th><th scope="col">Live weight</th><th scope="col">Dressed weight</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.batchId}>
        <th scope="row"><strong>{row.batchName}</strong><span>{row.harvests} harvest{row.harvests === 1 ? "" : "s"} · {row.firstDate === row.lastDate ? fmtDate(row.lastDate) : `${fmtDate(row.firstDate)} to ${fmtDate(row.lastDate)}`}</span>{row.unreconciled > 0 && <span className="broiler-history-warn">{row.unreconciled} harvest{row.unreconciled === 1 ? "" : "s"} where the birds sent do not add up</span>}</th>
        <td className="num">{row.sent.toLocaleString()}</td>
        <td className="num">{row.slaughtered.toLocaleString()}</td>
        <td className="num">{row.condemned.toLocaleString()}</td>
        <td className="num">{row.deadOnArrival.toLocaleString()}</td>
        <td className="num">{row.rejected.toLocaleString()}</td>
        <td>{fmtKg(row.liveKg, row.liveKgMissing, row.harvests)}</td>
        <td>{fmtKg(row.dressedKg, row.dressedKgMissing, row.harvests)}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}
