"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { HEALTH_OPERATIONS, currentHealthOperation, withdrawalChecks, type WithdrawalBlockerRow } from "@/lib/health-operations.mjs";

/** Directive §44: one sub-navigation across Health (its tabs), the treatment and test forms, and Farm Vision. */
export function HealthOpsNav({ tab }: { tab?: string }) {
  const pathname = usePathname() || "";
  const current = currentHealthOperation(pathname, tab);
  return <nav className="workspace-nav" aria-label="Health and biosecurity">
    {HEALTH_OPERATIONS.map((op) => <a key={op.key} href={op.href} aria-current={op.key === current ? "page" : undefined}>{op.label}</a>)}
  </nav>;
}

const fmt = (day: string) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))).toLocaleDateString();

/**
 * Directive §44 withdrawal checks: which flocks may not go for harvest or egg sales today, and when each clears.
 * Read-only; the server applies the same rule the harvest and egg routes use.
 */
export function WithdrawalChecks({ id, refreshKey }: { id: string; refreshKey?: unknown }) {
  const [state, setState] = useState<{ date: string; blockers: WithdrawalBlockerRow[] } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health/treatments?withdrawal=current", { cache: "no-store", signal: controller.signal })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d?.error || "Could not load withdrawal checks."); return d; })
      .then((d) => { setState({ date: String(d.date), blockers: Array.isArray(d.blockers) ? d.blockers : [] }); setError(""); })
      .catch((e) => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load withdrawal checks."); });
    return () => controller.abort();
  }, [refreshKey]);

  const rows = state ? withdrawalChecks(state.blockers, state.date) : [];
  return <section className="section card" id={id} aria-labelledby={id + "-title"}>
    <div className="section-head"><div><div className="hero-kicker">Withdrawal checks</div><h3 id={id + "-title"}>Flocks held for food safety today</h3><p>Harvest and egg sales are refused for these flocks until their treatments clear. This uses the same rule as the harvest and egg records.</p></div><span className={rows.length ? "badge badge-danger" : "badge"}>{state ? `${rows.length} HELD` : "…"}</span></div>
    {error ? <p className="notice" role="alert">{error}</p> : !state ? <div className="empty">Checking treatments…</div> : rows.length === 0 ? <div className="ds-empty" role="status">No flock is under a withdrawal period today.</div> : <div className="ds-table-wrap"><table className="ds-table withdrawal-checks">
      <thead><tr><th scope="col">Flock</th><th scope="col">Treatments</th><th scope="col">Clear for food</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.batchId ?? "farm"}>
        <th scope="row"><strong>{row.name}</strong></th>
        <td>{row.treatments.map((t) => <span key={t.id}>{t.productName}{t.clearsOn ? ` · clears ${fmt(t.clearsOn)}` : " · no clearance date"}</span>)}</td>
        <td>{row.openEnded ? <><strong>Held until reviewed</strong><span>A treatment has no clearance date. End it, or set its withdrawal, on Treatments.</span></> : <><strong>{row.clearsOn ? fmt(row.clearsOn) : "—"}</strong><span>{row.daysLeft === 0 ? "clears today" : `${row.daysLeft} day${row.daysLeft === 1 ? "" : "s"} to go`}</span></>}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}
