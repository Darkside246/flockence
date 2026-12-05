"use client";
import { formatDateTime } from "@/lib/ds-format.mjs";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Nav } from "@/components/nav";
import type { DeviceReading } from "@/lib/device-readings";
import { confirmBox } from "@/components/ask-dialog";
import { EnvironmentReadings, MonitoringNav } from "@/components/monitoring-operations";
import { gatewayConnection, splitReadings, type ReadingRow } from "@/lib/monitoring-operations.mjs";

type DeviceLink = { id: string; name: string; observedAt: string | null; devices: DeviceReading[] };
type Registry = { enabled: boolean; owner: boolean; links: DeviceLink[] };
const endpoint = "/api/device-gateways";

const descriptions: Record<DeviceReading["kind"], string> = {
  temperature: "Temperature", humidity: "Humidity", power: "Power",
  door: "Door or contact", leak: "Water leak", switch: "Switch",
};

function displayReading(reading: DeviceReading) {
  if (reading.value === null) return "Unavailable";
  if (reading.kind === "door") return reading.value === "on" ? "Open" : "Closed";
  if (reading.kind === "leak") return reading.value === "on" ? "Water detected" : "Dry";
  if (reading.kind === "switch") return reading.value === "on" ? "On" : "Off";
  if (reading.kind === "temperature") return reading.value + " °C";
  if (reading.kind === "humidity") return reading.value + "%";
  return reading.value + " W";
}

/** Sensors or smart devices from every gateway, each with the gateway it came through and when that gateway last reported. */
function ReadingTable({ rows, empty }: { rows: ReadingRow<DeviceReading>[]; empty: string }) {
  if (rows.length === 0) return <p>{empty}</p>;
  return <div className="ds-table-wrap"><table className="ds-table">
    <thead><tr><th scope="col">Device</th><th scope="col">Reading</th><th scope="col">Gateway</th><th scope="col">As of</th></tr></thead>
    <tbody>{rows.map(({ key, gateway, connection, device }) => <tr key={key}>
      <th scope="row"><strong>{device.name}</strong><span>{descriptions[device.kind]}</span></th>
      <td>{displayReading(device)}</td>
      <td>{gateway}</td>
      <td>{connection.observedAt ? <><time dateTime={connection.observedAt}>{formatDateTime(connection.observedAt)}</time>{connection.state === "stale" && <span className="muted"> · stale</span>}</> : "No report yet"}</td>
    </tr>)}</tbody>
  </table></div>;
}

async function request<T>(path: string, init?: RequestInit) {
  const response = await fetch(path, { ...init, cache: "no-store" });
  const value = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(value.error || "Could not load farm devices.");
  return value as T;
}

export default function DevicesPage() {
  const [registry, setRegistry] = useState<Registry | null>(null);
  const [name, setName] = useState("");
  const [credential, setCredential] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await request<Registry>(endpoint);
      setRegistry(data);
      if (!data.owner || !data.enabled) setCredential("");
      setClock(Date.now());
      setError("");
    } catch (error) {
      setRegistry(null);
      setCredential("");
      setError(error instanceof Error ? error.message : "Could not load farm devices.");
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => { void load(); }, 60_000);
    return () => window.clearInterval(interval);
  }, [load]);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setCredential("");
    try {
      const result = await request<{ token: string }>(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }),
      });
      setCredential(result.token);
      setName("");
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not link this gateway.");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect(link: DeviceLink) {
    if (busy || !(await confirmBox({ title: `Disconnect ${link.name}?`, detail: "Its upload credential is revoked and it stops sending readings.", confirm: "Disconnect", danger: true }))) return;
    setBusy(true);
    setError("");
    try {
      await request(endpoint + "/" + link.id, { method: "DELETE" });
      setCredential("");
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not disconnect this gateway.");
    } finally {
      setBusy(false);
    }
  }

  const readings = splitReadings(registry?.links, clock);

  return <div className="shell">
    <header className="topbar"><div className="brand"><div><h1>Devices</h1><p>Camera feeds, gateways, sensors and smart devices linked to your farm.</p></div></div></header>
    <Nav />
    <main id="main" tabIndex={-1} className="main">
      <MonitoringNav />
      <section className="card" id="cameras"><div className="section-head">
        <div><h2>Cameras</h2><p>View your farm’s feeds or connect Blink, Wyze, and compatible network cameras. Each camera’s connection state is shown on Cameras.</p></div>
        <div className="ds-actions"><Link className="button" href="/cameras#live">Open Cameras</Link><Link className="button" href="/cameras#setup">Camera setup</Link></div>
      </div></section>
      <section className="card" id="gateways">
        <div className="section-head">
          <div><h2>Gateways</h2><p>Home Assistant gateways connected to this farm, and when each last reported. Camera snapshot gateways are under <Link href="/cameras#setup">Camera setup</Link>.</p></div>
          <button className="button" type="button" onClick={() => void load()}>Refresh readings</button>
        </div>
        {error && <p role="alert">{error}</p>}
        {!registry && !error && <p role="status">Loading devices…</p>}
        {registry && !registry.enabled && <p>Smart device gateway setup is unavailable on this server.</p>}
        {registry?.enabled && registry.owner && <form className="form" onSubmit={add}>
          <label>Gateway name<input required maxLength={48} value={name} onChange={(event) => setName(event.target.value)} placeholder="Barn Home Assistant" /></label>
          <button className="button" type="submit" disabled={busy || !name.trim()}>Link Home Assistant gateway</button>
        </form>}
        {credential && <div>
          <p>Copy this upload credential to your farm gateway. It is shown once and grants upload access to this gateway.</p>
          <label>Gateway credential<textarea rows={3} readOnly value={credential} onFocus={(event) => event.target.select()} spellCheck={false} autoComplete="off" /></label>
          <button className="button" type="button" onClick={() => setCredential("")}>Hide credential</button>
        </div>}
        {registry?.enabled && registry.links.length === 0 && <p>No smart device gateways connected.</p>}
        {registry?.links.map((link) => {
          const connection = gatewayConnection(link.observedAt, clock);
          return <article key={link.id} className="card">
            <div className="section-head">
              <div><h3>{link.name}</h3>
                <p>{connection.label}{connection.observedAt && <>. Last reported <time dateTime={connection.observedAt}>{formatDateTime(connection.observedAt)}</time></>} · {link.devices.length} device{link.devices.length === 1 ? "" : "s"}</p>
              </div>
              <div className="ds-actions">
                <span className={connection.state === "reporting" ? "badge" : "badge badge-danger"}>{connection.state === "reporting" ? "REPORTING" : connection.state === "stale" ? "STALE" : "WAITING"}</span>
                {registry.owner && <button className="button" type="button" disabled={busy} onClick={() => void disconnect(link)}>Disconnect gateway</button>}
              </div>
            </div>
          </article>;
        })}
      </section>
      {registry?.enabled && <>
        <section className="card" id="sensors">
          <div className="section-head"><div><h2>Sensors</h2><p>Temperature, humidity, door and leak sensors, as last reported by their gateway.</p></div></div>
          <ReadingTable rows={readings.sensors} empty="No sensors reported yet." />
        </section>
        <section className="card" id="smart-devices">
          <div className="section-head"><div><h2>Smart devices</h2><p>Switches and power meters, as last reported. Flockence shows their state; it does not switch them.</p></div></div>
          <ReadingTable rows={readings.smartDevices} empty="No smart devices reported yet." />
        </section>
      </>}
      <EnvironmentReadings id="environment" refreshKey={clock} />
    </main>
  </div>;
}
