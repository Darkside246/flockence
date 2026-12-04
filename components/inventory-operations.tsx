"use client";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/auth-gate";
import { currentInventoryOperation, stockByProduct, visibleInventoryOperations } from "@/lib/inventory-operations.mjs";
import { calendarDateInTimeZone } from "@/lib/poultry-metrics.mjs";

/** Directive §45: one sub-navigation across Inventory, Suppliers and (where switched on) Movements. */
export function InventoryOpsNav() {
  const session = useSession();
  const pathname = usePathname() || "";
  const current = currentInventoryOperation(pathname);
  const ops = visibleInventoryOperations({ agridata: session?.agridata, role: session?.role });
  return <nav className="workspace-nav" aria-label="Inventory and supplies">
    {ops.map((op) => <a key={op.key} href={op.href} aria-current={op.path === pathname && op.key === current ? "page" : undefined}>{op.label}</a>)}
  </nav>;
}

const fmtDay = (day: string) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))).toLocaleDateString();
const fmtQty = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 3 });

/** Directive §45 current stock by product, from the lots already listed under Current stock. Read-only. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function StockByProduct({ id, items }: { id: string; items: any[] }) {
  const today = calendarDateInTimeZone(new Date()) ?? new Date().toISOString().slice(0, 10);
  const rows = stockByProduct(items, today);
  return <section className="section card" id={id} aria-labelledby={id + "-title"}>
    <div className="section-head"><div><h2 id={id + "-title"}>Stock by product</h2><p>Available lots added up by product and unit, from the same inventory records as Current stock. Cost basis stays per lot in Current stock.</p></div><span className="badge">{rows.length} PRODUCT{rows.length === 1 ? "" : "S"}</span></div>
    {rows.length === 0 ? <div className="ds-empty">No stock on hand.</div> : <div className="ds-table-wrap"><table className="ds-table stock-by-product">
      <thead><tr><th scope="col">Product</th><th scope="col" className="num">Available</th><th scope="col" className="num">Reserved</th><th scope="col">Recorded weight</th><th scope="col">Use-by</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.product + "|" + row.unit}>
        <th scope="row"><strong>{row.product}</strong><span>{row.availableLots} available lot{row.availableLots === 1 ? "" : "s"}{row.condemnedLots > 0 ? ` · ${row.condemnedLots} condemned, not for sale` : ""}</span></th>
        <td className="num">{fmtQty(row.available)} <span>{row.unit}</span></td>
        <td className="num">{row.reserved > 0 ? <>{fmtQty(row.reserved)} <span>{row.unit}</span></> : "—"}</td>
        <td>{row.availableLots === 0 ? "—" : row.lotsWithoutWeight === row.availableLots ? "Not recorded" : `${fmtQty(row.weightKg)} kg${row.lotsWithoutWeight > 0 ? ` (${row.lotsWithoutWeight} lot${row.lotsWithoutWeight === 1 ? "" : "s"} not weighed)` : ""}`}</td>
        <td>{row.pastUseByLots > 0 && <strong className="stock-past-use-by">{row.pastUseByLots} lot{row.pastUseByLots === 1 ? "" : "s"} past use-by</strong>}{row.nearestUseBy ? <span>Next: {fmtDay(row.nearestUseBy)}</span> : row.pastUseByLots === 0 ? <span>No use-by recorded</span> : null}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}
