"use client";

import { useEffect, useState, type FormEvent } from "react";

type Provider = "GOVEE" | "SENSORPUSH";
type SensorRow = { id: string; name: string; on: boolean; historyTo?: string | null; reading: { readAt: string; temperatureC: number; humidityPercent: number | null } | null };
type Account =
  | { provider: Provider; connected: false }
  | { provider: Provider; connected: true; connectedAt: string; lastPollAt: string | null; lastError: string | null; account: string; sensors: SensorRow[] };

const BRANDS: Record<Provider, { name: string; how: string }> = {
  GOVEE: { name: "Govee", how: "Thermometers and hygrometers on Wi-Fi, or with a Govee gateway." },
  SENSORPUSH: { name: "SensorPush", how: "Sensors with a SensorPush G1 Wi-Fi gateway." },
};

async function send(method: string, body?: unknown) {
  const r = await fetch("/api/sensor-accounts", { method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "That did not work. Try again.");
  return d as { accounts: Account[] };
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString();
};

/**
 * Settings → Devices: like the camera connections, choose the sensor brand first, then only that brand's sign-in (or,
 * once connected, its sensors) is shown. Opens on the first connected brand, if any.
 */
export function SensorAccounts() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState("");
  const [provider, setProvider] = useState<Provider | "">("");
  useEffect(() => {
    send("GET").then(d => {
      setAccounts(d.accounts);
      setProvider(p => p || (d.accounts.find(a => a.connected)?.provider ?? ""));
    }).catch(e => setError(e.message));
  }, []);
  const chosen = accounts?.find(a => a.provider === provider) ?? null;
  const connected = accounts?.filter(a => a.connected).map(a => BRANDS[a.provider].name) ?? [];

  return <section className="section card">
    <div className="section-head"><div><div className="hero-kicker">Smart devices</div><h3>Thermometers and humidity sensors</h3><p>Choose your sensor brand to connect it, or to see and choose its sensors. Flockence reads them about every 10 minutes and uses them in flock checks, Farm Vision and alerts.</p></div></div>
    {error && <p className="notice" role="alert">{error}</p>}
    {!accounts && !error && <p className="muted" role="status">Loading your sensor accounts…</p>}
    {accounts && <>
      <label className="sensor-brand-pick">Sensor brand
        <select value={provider} onChange={e => setProvider(e.target.value as Provider | "")}>
          <option value="">Select a brand</option>
          {accounts.map(a => <option key={a.provider} value={a.provider}>{BRANDS[a.provider].name}{a.connected ? " (connected)" : ""}</option>)}
        </select>
      </label>
      {connected.length > 0 && <p className="muted sensor-meta">Connected: {connected.join(" and ")}.</p>}
      {chosen && <AccountCard key={chosen.provider} account={chosen} onChange={setAccounts} />}
    </>}
    <p className="muted sensor-foot">Your key or password is kept encrypted for this farm and never shown again. Only Govee&apos;s and SensorPush&apos;s own servers are contacted.</p>
  </section>;
}

function AccountCard({ account, onChange }: { account: Account; onChange: (a: Account[]) => void }) {
  const brand = BRANDS[account.provider];
  const [apiKey, setApiKey] = useState(""), [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [busy, setBusy] = useState(""), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const [ticked, setTicked] = useState<string[]>(account.connected ? account.sensors.filter(s => s.on).map(s => s.id) : []);
  useEffect(() => { if (account.connected) setTicked(account.sensors.filter(s => s.on).map(s => s.id)); }, [account]);

  async function run(label: string, work: () => Promise<{ accounts: Account[] }>, done: string) {
    setBusy(label); setErr(""); setMsg("");
    try { const d = await work(); onChange(d.accounts); setMsg(done); setApiKey(""); setPassword(""); }
    catch (e) { setErr(e instanceof Error ? e.message : "That did not work."); }
    finally { setBusy(""); }
  }

  function connect(event: FormEvent) {
    event.preventDefault();
    void run("connect", () => send("POST", account.provider === "GOVEE" ? { provider: "GOVEE", apiKey } : { provider: "SENSORPUSH", email, password }), `${brand.name} connected.`);
  }

  return <article className={"sensor-account" + (account.connected ? " is-connected" : "")}>
    <header className="sensor-account-head">
      <span className="sensor-brand" aria-hidden="true">{brand.name.slice(0, 1)}</span>
      <div><h4>{brand.name}</h4><p className="muted">{brand.how}</p></div>
      <span className={"sensor-status" + (account.connected ? " on" : "")}>{account.connected ? "Connected" : "Not connected"}</span>
    </header>

    {!account.connected && <form className="sensor-connect" onSubmit={connect}>
      {account.provider === "GOVEE" ? <>
        <ol className="sensor-steps">
          <li>Open the <strong>Govee Home</strong> app.</li>
          <li>Tap <strong>Profile → Settings → About Us → Apply for API Key</strong>.</li>
          <li>Govee emails you the key. Paste it here.</li>
        </ol>
        <label>Govee API key<input value={apiKey} onChange={e => setApiKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder="1a2b3c4d-…" required /></label>
      </> : <>
        <p className="muted sensor-steps-note">Use the email and password of your SensorPush app. Sign in once at dashboard.sensorpush.com first to accept SensorPush&apos;s terms.</p>
        <label>SensorPush email<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" required /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" required /></label>
      </>}
      <button type="submit" className="button button-primary" disabled={Boolean(busy)}>{busy === "connect" ? "Checking…" : `Connect ${brand.name}`}</button>
    </form>}

    {account.connected && <>
      <p className="sensor-meta">{account.account} · {account.lastPollAt ? `Last read ${ago(account.lastPollAt)}` : "Not read yet"}</p>
      {account.lastError && <p className="notice" role="status">{account.lastError}</p>}
      {account.provider === "SENSORPUSH" && account.sensors.some(s => s.on) && <p className="muted sensor-meta">{historyText(account.sensors.filter(s => s.on))}</p>}
      {account.sensors.length === 0 ? <p className="muted">No thermometers were found in this account. Add them in the {brand.name} app, then reconnect.</p>
        : <ul className="sensor-list">{account.sensors.map(s => <li key={s.id}>
          <label className={"sensor-row" + (ticked.includes(s.id) ? " is-on" : "")}>
            <input type="checkbox" checked={ticked.includes(s.id)} onChange={e => setTicked(t => e.target.checked ? [...t, s.id] : t.filter(x => x !== s.id))} />
            <span className="sensor-name">{s.name}</span>
            <span className="sensor-value">{s.reading ? `${s.reading.temperatureC.toFixed(1)}°C${s.reading.humidityPercent != null ? ` · ${Math.round(s.reading.humidityPercent)}%` : ""}` : "—"}</span>
          </label>
        </li>)}</ul>}
      <div className="sensor-actions">
        <button type="button" className="button button-primary" disabled={Boolean(busy)} onClick={() => void run("save", () => send("PATCH", { provider: account.provider, on: ticked, readNow: true }), "Saved and read.")}>{busy === "save" ? "Reading…" : "Save and read now"}</button>
        <button type="button" className="button" disabled={Boolean(busy)} onClick={() => void run("off", () => send("DELETE", { provider: account.provider }), `${brand.name} disconnected. Past readings are kept.`)}>{busy === "off" ? "Disconnecting…" : "Disconnect"}</button>
      </div>
    </>}
    {err && <p className="dialog-error" role="alert">{err}</p>}
    {msg && <p className="sensor-ok" role="status">{msg}</p>}
  </article>;
}

/** SensorPush history fill: filled automatically from SensorPush's cloud (never from the thermometers themselves). */
function historyText(sensors: SensorRow[]) {
  const behind = sensors.map(s => s.historyTo ? Date.parse(s.historyTo) : 0).reduce((a, b) => Math.min(a, b), Number.POSITIVE_INFINITY);
  if (!Number.isFinite(behind) || behind === 0) return "History: the last 30 days are being brought in from SensorPush in the background. This reads SensorPush's cloud, not the thermometers, so batteries are not used.";
  if (Date.now() - behind < 30 * 60_000) return "History: up to date. Any gap (server or gateway offline) is filled in automatically from SensorPush.";
  return `History: being brought in from SensorPush, filled up to ${new Date(behind).toLocaleDateString(undefined, { day: "numeric", month: "short" })}. Batteries are not used.`;
}
