"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BUSINESS_OPERATIONS, transactionHistory } from "@/lib/business-operations.mjs";

/** Directive §46: one sub-navigation across the Finances sections and the profitability report. */
export function BusinessOpsNav() {
  const pathname = usePathname() || "";
  return <nav className="workspace-nav" aria-label="Business and finances">
    {BUSINESS_OPERATIONS.map((op) => <a key={op.key} href={op.href} aria-current={op.href.split("#")[0] === pathname && op.key === "profitability" ? "page" : undefined}>{op.label}</a>)}
  </nav>;
}

const KIND_LABEL: Record<string, string> = {
  FEED_PURCHASE: "Feed purchase", EXPENSE: "Expense", SALE_LIVE_BIRDS: "Live bird sale", SALE_PRODUCTS: "Product sale", SALE_MIXED: "Sale: live birds and products", ORDER_OPEN: "Open order", HOUSEHOLD: "Household use",
};
const fmtDay = (d: string) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).toLocaleDateString();
const getList = (url: string) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("Could not load " + url)))).then((d) => (Array.isArray(d) ? d : []));

/** Directive §46 transaction history: feed purchases, expenses, sales and household use in one list. Read-only; no totals. */
export function TransactionHistory({ id, refreshKey, money }: { id: string; refreshKey?: unknown; money: (minor: number) => string }) {
  const [data, setData] = useState<ReturnType<typeof transactionHistory> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    Promise.all([getList("/api/feed"), getList("/api/expenses"), getList("/api/sales"), getList("/api/household")])
      .then(([feed, expenses, sales, household]) => { if (live) { setData(transactionHistory({ feed, expenses, sales, household })); setError(""); } })
      .catch(() => { if (live) setError("Could not load the transaction history."); });
    return () => { live = false; };
  }, [refreshKey]);
  const rows = data?.rows.slice(0, 60) ?? [];
  return <section className="card" id={id} aria-labelledby={id + "-title"}>
    <div className="section-head"><div><h3 id={id + "-title"}>Transaction history</h3><p>Feed purchases, expenses, sales and household use in one list, newest first.{data?.since ? ` Complete back to ${fmtDay(data.since)}; older records are in the lists above and in Reports.` : ""} Household use is shown at its estimated value and is never revenue.</p></div><span className="badge">{data ? `${rows.length} SHOWN` : "…"}</span></div>
    {error ? <p className="notice" role="alert">{error}</p> : !data ? <div className="empty">Loading…</div> : rows.length === 0 ? <div className="ds-empty">No transactions recorded yet.</div> : <div className="ds-table-wrap"><table className="ds-table transaction-history">
      <thead><tr><th scope="col">Date</th><th scope="col">What</th><th scope="col" className="num">Money in</th><th scope="col" className="num">Money out</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}>
        <td>{fmtDay(row.date)}</td>
        <th scope="row"><strong>{KIND_LABEL[row.kind]}</strong><span>{row.label}{row.detail ? " · " + row.detail : ""}</span></th>
        <td className="num">{row.flow === "in" ? <>{money(row.amountMinor)}{row.paidMinor !== undefined && row.paidMinor < row.amountMinor && <span>{money(row.paidMinor)} paid</span>}</> : row.flow === "none" ? <span>{money(row.amountMinor)} {row.kind === "ORDER_OPEN" ? "on order" : "est. value"}</span> : "—"}</td>
        <td className="num">{row.flow === "out" ? money(row.amountMinor) : "—"}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}
