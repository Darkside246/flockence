"use client";
import { useEffect, useState } from "react";
import type { BirdFactors, BroodingCheck, ForecastCheck, HeatHour, HeatLevel, HeatNight, HeatWindow, PenFlock } from "@/lib/heat-forecast-rules.mjs";

type Pen = {
  id: string; name: string; housingMode: string; sensors: string[];
  sensorNow: { c: number; rh: number | null; sensor: string; readAt: string } | null;
  learned: { pairs: number; allDay: { dC: number; dRh: number; pairs: number } | null; blocks: number; sunnyMidday: { dC: number; pairs: number } | null; cloudyMidday: { dC: number; pairs: number } | null } | null;
  flocks: PenFlock[]; factors: BirdFactors; hours: HeatHour[]; windows: HeatWindow[]; nights: HeatNight[]; brooding: BroodingCheck[]; level: HeatLevel | null;
  check?: ForecastCheck | null;
};
type About = { index: string; wetBulb: string; limits: { ALERT: number; DANGER: number; EMERGENCY: number }; airMs: number; actions: { text: string; source: string }[] };
type Forecast = { ok: true; generatedAt: string; weatherFetchedAt: string; location: string; today: string; pens: Pen[]; about: About } | { ok: false; reason: string; about: About };

const LABEL: Record<HeatLevel, string> = { OK: "No heat stress expected", ALERT: "Heat alert", DANGER: "Heat danger", EMERGENCY: "Heat emergency" };
const CHIP: Record<HeatLevel, string> = { OK: "ok", ALERT: "warn", DANGER: "danger", EMERGENCY: "danger heat-emergency" };
const nextDay = (d: string) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
const dayWord = (date: string, today: string) => (date === today ? "Today" : date === nextDay(today) ? "Tomorrow" : date);
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** How the forecast did against this pen's own thermometer (danger or worse, the level that sends a message). */
function checkText(c: ForecastCheck) {
  const day = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
  const parts = [`Checked against this pen's thermometer over the last ${day(c.days)}: danger forecast on ${day(c.forecastDanger)}, measured on ${day(c.measuredDanger)}.`];
  if (c.measuredDanger || c.forecastDanger) parts.push(`Caught ${c.caught} of ${c.measuredDanger}${c.missed ? `, missed ${c.missed} (${c.misses.map(short).join(", ")})` : ""}${c.falseAlarms ? `, ${c.falseAlarms} false alarm${c.falseAlarms === 1 ? "" : "s"} (${c.falseDays.map(short).join(", ")})` : ", no false alarms"}.`);
  return parts.join(" ");
}

function basisText(p: Pen) {
  if (!p.sensors.length) return "From the outside weather only: no thermometer is linked to this pen. Under a hot roof the pen can be hotter than outside, so link a thermometer (Settings → Devices → Sensors and pens) and the forecast learns how this pen runs.";
  if (!p.learned?.allDay) return `Thermometer ${p.sensors.join(", ")} is linked, but there are not yet enough readings at the same times as the outside weather to learn this pen (${p.learned?.pairs ?? 0} so far). Until then the outside weather is used.`;
  const d = p.learned.allDay.dC;
  const vs = (x: number) => `${Math.abs(x)} °C ${x >= 0 ? "hotter" : "cooler"}`;
  const { sunnyMidday: sun, cloudyMidday: cloud } = p.learned;
  const sky = sun && cloud ? ` Between 12:00 and 15:00 it runs ${vs(sun.dC)} than outside when sunny and ${vs(cloud.dC)} when cloudy, and the forecast's cloud cover picks which one to use.`
    : sun || cloud ? ` Between 12:00 and 15:00 on ${sun ? "sunny" : "cloudy"} days it runs ${vs((sun ?? cloud)!.dC)} than outside; ${sun ? "cloudy" : "sunny"} days are still being learned.`
    : " Sunny and cloudy days are still being learned separately.";
  return `Learned from ${p.learned.pairs.toLocaleString()} readings of ${p.sensors.join(", ")} beside the outside weather: this pen runs about ${vs(d)} than outside over the day${p.learned.blocks ? `, worked out separately for ${p.learned.blocks} times of day` : ""}.${sky}`;
}

/** The 48-hour heat forecast for each pen: the weather, how each pen runs compared with outside, and the birds in it. */
export function HeatForecast() {
  const [data, setData] = useState<Forecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => {
    setError(null);
    fetch("/api/heat-forecast").then(async (r) => { if (!r.ok) throw new Error(); setData(await r.json()); }).catch(() => setError("The heat forecast could not be loaded."));
  };
  useEffect(load, []);
  const hot = data?.ok ? data.pens.some((p) => p.level && p.level !== "OK") : false;

  return <section className="card heat-forecast" id="heat-forecast" aria-labelledby="heat-forecast-title">
    <div className="section-head"><div><h2 id="heat-forecast-title">Heat forecast, next 48 hours</h2>
      <p>For each pen, from the weather forecast, how hot that pen runs compared with outside, and the birds in it. A warning only: it never changes a record.</p></div>
      <div className="ds-actions"><button className="button" onClick={load}>Refresh</button></div></div>
    {error ? <p className="notice" role="alert">{error}</p>
      : !data ? <p className="muted">Working out the heat forecast…</p>
      : !data.ok ? <div className="ds-empty" role="status">{data.reason}</div>
      : <>
        <p className="muted heat-made">Weather, humidity and cloud cover for {data.location}, hour by hour (the farm's pinned location, set in Settings). Forecast made {time(data.generatedAt)} from weather fetched at {time(data.weatherFetchedAt)}.</p>
        <div className="heat-pens">{data.pens.map((p) => <article key={p.id} className="heat-pen">
          <header><h3>{p.name}</h3>
            {p.level ? <span className={`ds-chip ${CHIP[p.level]}`}>{LABEL[p.level]}</span> : <span className="ds-chip plain">Not rated</span>}</header>
          {p.windows.length > 0
            ? <ul className="heat-windows">{p.windows.map((w) => <li key={w.date + w.start}><strong>{dayWord(w.date, data.today)} {w.start}–{w.end}</strong> <span className={`ds-chip ${CHIP[w.level]}`}>{LABEL[w.level]}</span> <span className="muted">house up to {w.peakHouseC} °C{w.peakHouseRh != null ? `, ${Math.round(w.peakHouseRh)}% humidity at the worst hour` : ""}</span></li>)}</ul>
            : p.level ? <p className="muted">No hours above the alert line in the next 48 hours.</p> : null}
          {p.sensorNow && <p className="heat-now">Now in the pen: <strong>{p.sensorNow.c} °C</strong>{p.sensorNow.rh != null ? `, ${Math.round(p.sensorNow.rh)}% humidity` : ""} <span className="muted">({p.sensorNow.sensor}, {time(p.sensorNow.readAt)})</span></p>}
          {p.hours[0]?.sensorSuspect && <p className="heat-suspect">Check the pen now: this reading is far above what this pen usually is at this hour (about {p.hours[0].sensorSuspect.expectedC} °C). It could be real heat (fans or curtains, a heater left on) or the thermometer moved or faulty. While readings stay this far off, the forecast uses the usual value, so a reading like this sends no heat message on its own.</p>}
          {p.nights.filter((n) => n.hours >= 6).length > 0 && <ul className="heat-nights">{p.nights.filter((n) => n.hours >= 6).map((n) => <li key={n.night}>
            <strong>{n.night === data.today ? "Tonight" : n.night === nextDay(data.today) ? "Tomorrow night" : `Night of ${n.night}`}:</strong> coolest about {n.coolestC} °C{n.coolestAt ? ` at ${n.coolestAt.slice(11, 16)}` : ""}{n.hot ? <> <span className="ds-chip warn">Hot night</span> {n.alertHours} hours above the alert line, so no cool-down after the day</> : n.alertHours ? `, ${n.alertHours} hour${n.alertHours === 1 ? "" : "s"} above the alert line` : ""}
          </li>)}</ul>}
          {p.brooding.length > 0 && <ul className="heat-notes">{p.brooding.map((b) => <li key={b.flock}><strong>{b.flock} (chicks, day {b.ageDays}):</strong> the pen is forecast at about {b.houseC} °C with {Math.round(b.houseRh)}% humidity {dayWord(b.time.slice(0, 10), data.today).toLowerCase()} at {b.time.slice(11, 16)}, against Cobb's target of about {b.targetC} °C for this age and humidity. Check the chicks can move away from the heat, and turn heaters down.</li>)}</ul>}
          <HourStrip hours={p.hours} today={data.today} />
          {[...p.factors.reasons, ...p.factors.notes].length > 0 && <ul className="heat-notes">{p.factors.reasons.map((r) => <li key={r}><strong>Raised one level:</strong> {r}</li>)}{p.factors.notes.map((n) => <li key={n} className="muted">{n}</li>)}</ul>}
          <p className="muted heat-basis">{basisText(p)}</p>
          {p.check && p.check.days > 0 && <p className="muted heat-basis">{checkText(p.check)}</p>}
        </article>)}</div>
        {hot && <details className="heat-actions" open><summary>Get ready before the hot hours</summary><ul>{data.about.actions.map((a) => <li key={a.text}>{a.text} <span className="muted">({a.source})</span></li>)}</ul></details>}
      </>}
    {data && <details className="heat-about"><summary>How this is worked out</summary>
      <p className="muted">Heat index: {data.about.index}. It combines the pen's temperature, humidity (through the wet-bulb temperature, because humid air stops birds cooling themselves by panting; {data.about.wetBulb}) and air speed. Above {data.about.limits.ALERT} is an alert, above {data.about.limits.DANGER} danger and above {data.about.limits.EMERGENCY} an emergency, the limits for about two hours in the heat. Air speed at the birds is not known, so still air ({data.about.airMs} m/s) is assumed, the cautious choice; fans that move air over the birds lower the real risk.</p>
      <p className="muted">The index was measured on 46-day-old, 2.8 kg broilers. Brooding chicks are not rated with it; instead the pen is compared with Cobb's target temperature for their age at the forecast humidity (Cobb Broiler Management Guide 2020), and named only when more than 3 °C above it. Messages are sent for danger or worse (on the day from 06:00, and from 15:00 the day before), and from 15:00 for a hot night: 3 or more hours above the alert line between 21:00 and 06:00, when the birds cannot lose the heat of the day.</p>
    </details>}
  </section>;
}

function HourStrip({ hours, today }: { hours: HeatHour[]; today: string }) {
  if (!hours.length) return null;
  return <div className="heat-strip-wrap" role="region" aria-label="Hour by hour" tabIndex={0}>
    <ol className="heat-strip">{hours.map((h) => {
      const clock = h.time.slice(11, 13);
      const label = `${dayWord(h.time.slice(0, 10), today)} ${h.time.slice(11, 16)}: pen about ${h.houseC} °C, ${h.houseRh}% humidity${h.cloudPercent != null ? `, ${h.cloudPercent}% cloud${h.sky ? ` (${h.sky === "SUNNY" ? "sunny" : "cloudy"})` : ""}` : ""}${h.index != null ? `, heat index ${h.index}` : ""}${h.level ? ` (${LABEL[h.level]})` : ""}${h.basis === "SENSOR" ? ", measured now" : ""}`;
      return <li key={h.time} className={`heat-hour lvl-${(h.level ?? "none").toLowerCase()}`} title={label} aria-label={label}>
        <span className="heat-hour-bar" />
        <span className="heat-hour-label">{clock === "00" ? h.time.slice(8, 10) + "th" : Number(clock) % 3 === 0 ? clock : ""}</span>
      </li>;
    })}</ol>
  </div>;
}
