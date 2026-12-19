"use client";
import { formatDateTime } from "@/lib/ds-format.mjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MONITORING_OPERATIONS, readingAge } from "@/lib/monitoring-operations.mjs";

/** Directive §48: one sub-navigation across Cameras and Devices. */
export function MonitoringNav() {
  const pathname = usePathname() || "";
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash.replace(/^#/, ""));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const onPage = MONITORING_OPERATIONS.filter((op) => op.href.split("#")[0] === pathname);
  // Cameras opens on Live streams when no view is named, so the menu marks it.
  const current = onPage.find((op) => op.href.split("#")[1] === hash)?.key ?? (pathname === "/cameras" ? "live" : null);
  return <nav className="workspace-nav no-print" aria-label="Farm monitoring">
    {MONITORING_OPERATIONS.map((op) => <a key={op.key} href={op.href} aria-current={op.key === current ? "page" : undefined}>{op.label}</a>)}
  </nav>;
}

type EnvironmentReading = { sensor: string; readAt: string; temperatureC: number; humidityPercent: number | null };

/** Directive §48 environmental readings: the latest from each room thermometer, each with when it was measured. */
export function EnvironmentReadings({ id, refreshKey }: { id: string; refreshKey?: unknown }) {
  const [data, setData] = useState<{ windowDays: number; readings: EnvironmentReading[] } | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/environment-readings", { cache: "no-store", signal: controller.signal })
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d?.error || "Could not load environmental readings."); return d; })
      .then((d) => { setData(d); setNow(Date.now()); setError(""); })
      .catch((e) => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load environmental readings."); });
    return () => controller.abort();
  }, [refreshKey]);
  return <section className="card" id={id} aria-labelledby={id + "-title"}>
    <div className="section-head"><div><h2 id={id + "-title"}>Environmental readings</h2><p>The latest reading from each room thermometer linked in <Link href="/settings#devices">Settings → Devices &amp; plan</Link>, with when it was measured.{data ? ` Thermometers silent for more than ${data.windowDays} days are not shown.` : ""}</p></div></div>
    {error ? <p role="alert">{error}</p> : !data ? <p role="status">Loading readings…</p> : data.readings.length === 0 ? <div className="ds-empty"><strong>No thermometer readings in the last {data.windowDays} days</strong></div> :
      <div className="ds-table-wrap"><table className="ds-table readings-table" role="table">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Thermometer</th><th role="columnheader" scope="col" className="num">Temperature</th><th role="columnheader" scope="col" className="num">Humidity</th><th role="columnheader" scope="col">Measured</th></tr></thead>
        <tbody role="rowgroup">{data.readings.map((r) => <tr role="row" key={r.sensor}>
          <th role="rowheader" scope="row">{r.sensor}</th>
          <td role="cell" data-label="Temperature" className="num">{r.temperatureC.toFixed(1)} °C</td>
          <td role="cell" data-label="Humidity" className="num">{r.humidityPercent == null ? "Not measured" : r.humidityPercent.toFixed(0) + "%"}</td>
          <td role="cell" data-label="Measured" className="wide"><time dateTime={r.readAt}>{formatDateTime(r.readAt)}</time><span className="reading-note">{readingAge(r.readAt, now)}</span></td>
        </tr>)}</tbody>
      </table></div>}
  </section>;
}
