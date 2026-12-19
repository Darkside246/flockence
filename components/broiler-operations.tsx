"use client";
import { formatDate } from "@/lib/ds-format.mjs";
import { BROILER_OPERATIONS, broilerHarvestHistory, type HarvestEvent } from "@/lib/broiler-operations.mjs";

/** Directive §43: jumps to the broiler operations on this tab. The others have tabs of their own in the row above, so they are not listed twice. */
export function BroilerOpsNav({ tab }: { tab: string }) {
  return <nav className="layer-ops-nav" aria-label="On this tab">
    {BROILER_OPERATIONS.filter((op) => op.tab === tab).map((op) => <a key={op.key} href={op.href}>{op.label}</a>)}
  </nav>;
}

const fmtKg = (total: number, missing: number, harvests: number) =>
  missing === harvests ? "Not recorded" : total.toLocaleString(undefined, { maximumFractionDigits: 1 }) + " kg" + (missing > 0 ? ` (${missing} of ${harvests} not recorded)` : "");

/** Directive §43 "relevant production history": each broiler flock's harvests, from the slaughter records. Read-only. */
export function BroilerHistory({ id, events }: { id: string; events: HarvestEvent[] }) {
  const rows = broilerHarvestHistory(events);
  return <section className="section card" id={id} aria-labelledby={id + "-title"}>
    <div className="section-head"><div><h3 id={id + "-title"}>Harvests by flock</h3><p>From the slaughter records above. Weights are what was recorded; a harvest without a weight is counted, not estimated.</p></div>{rows.length > 0 && <span className="ds-chip plain">{rows.length} flock{rows.length === 1 ? "" : "s"}</span>}</div>
    {rows.length === 0 ? <div className="ds-empty"><strong>No harvests yet</strong><p>Each slaughter you record appears here.</p></div> : <div className="ds-table-wrap"><table className="ds-table readings-table broiler-history" role="table">
      <thead><tr><th scope="col">Flock</th><th scope="col" className="num">Sent</th><th scope="col" className="num">Slaughtered</th><th scope="col" className="num">Condemned</th><th scope="col" className="num">Dead on arrival</th><th scope="col" className="num">Rejected</th><th scope="col">Live weight</th><th scope="col">Dressed weight</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.batchId}>
        <th scope="row" role="rowheader"><strong>{row.batchName}</strong><span>{row.harvests} harvest{row.harvests === 1 ? "" : "s"} · {row.firstDate === row.lastDate ? formatDate(row.lastDate) : `${formatDate(row.firstDate)} to ${formatDate(row.lastDate)}`}</span>{row.unreconciled > 0 && <span className="broiler-history-warn">{row.unreconciled} harvest{row.unreconciled === 1 ? "" : "s"} where the birds sent do not add up</span>}</th>
        <td role="cell" data-label="Sent" className="num">{row.sent.toLocaleString()}</td>
        <td role="cell" data-label="Slaughtered" className="num">{row.slaughtered.toLocaleString()}</td>
        <td role="cell" data-label="Condemned" className="num">{row.condemned.toLocaleString()}</td>
        <td role="cell" data-label="Dead on arrival" className="num">{row.deadOnArrival.toLocaleString()}</td>
        <td role="cell" data-label="Rejected" className="num">{row.rejected.toLocaleString()}</td>
        <td role="cell" data-label="Live weight">{fmtKg(row.liveKg, row.liveKgMissing, row.harvests)}</td>
        <td role="cell" data-label="Dressed weight">{fmtKg(row.dressedKg, row.dressedKgMissing, row.harvests)}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}
