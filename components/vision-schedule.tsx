"use client";

import { penLabel } from "@/lib/pen-label.mjs";
import { useEffect, useState } from "react";
import { useSession } from "@/components/auth-gate";

type Camera = { name: string; source: "blink" | "rtsp" | "wyze"; liveSampling?: boolean; pen?: { id: string; name: string } | null };
type CameraPlan = { everyHours: number; mode: "video" | "still"; category: string; eggs?: boolean };
type EggWatch = { minEggs: number; remindHours: number };
const EGG_DEFAULT: EggWatch = { minEggs: 6, remindHours: 2 };
type HeatWatch = { enabled: boolean; hotStart: string; hotEnd: string; triggerC: number | null; source: "HOUSE" | "OUTSIDE" | "EITHER"; useForecast?: boolean; everyMinutes: number; extraPerDay: number };
type Schedule = { enabled: boolean; cameras: Record<string, CameraPlan>; dailyCap: number; keepDays: number; quietStart: string; quietEnd: string; recordings?: boolean; heat?: HeatWatch; eggWatch?: EggWatch };
const HEAT_DEFAULT: HeatWatch = { enabled: false, hotStart: "09:00", hotEnd: "16:00", triggerC: 30, source: "EITHER", useForecast: true, everyMinutes: 20, extraPerDay: 24 };
type CameraState = {
  lastRunAt?: string; lastResult?: "ok" | "failed"; lastMessage?: string; failures?: number; needsAttention?: boolean;
  birdsVisible?: number | null; questions?: string[]; lastSeverity?: string | null; eggs?: number; cracked?: number;
  oriya?: { sent: boolean; reason?: string; alerts?: number; birdsVisible?: number | null; whatsapp?: boolean } | null;
};
type Limits = { automatic: boolean; maxCameras: number; minIntervalHours: number; dailyCap: number; manualPerMonth: number; monthlyBudgetUsd: number };
type Data = {
  plan: { name: string; label: string; limits: Limits };
  usage: { month: string; manual: number; automatic: number; costUsd: number; unpricedCalls: number };
  model: { provider: string | null; name: string };
  schedule: Schedule; perDay: number; options: { intervals: number[] };
  state: { runsToday: number; lastRoundAt: string | null; cameras: Record<string, CameraState> };
  ready: { vision: boolean; cameras: boolean; liveVideo: boolean; timer: boolean };
  recordings?: { missing?: Record<string, string[]>; checkedAt?: string } | null;
  heatHours?: HotHours | null;
};
type HotHours = { days: number; shareByHour: number[]; hotStart: string | null; hotEnd: string | null };

const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
const DEFAULT_PLAN = (camera: Camera, minHours = 2): CameraPlan => ({ everyHours: Math.max(2, minHours), mode: camera.liveSampling ? "video" : "still", category: "PEN" });

/**
 * Automatic inspections: one switch, the cameras to include, how often. Sensible defaults (every 2 hours, live video
 * when available, quiet 19:00-05:30, 24 a day, pictures kept 30 days); everything else is folded away.
 */
export function VisionSchedule({ cameras }: { cameras: Camera[] }) {
  const isOwner = useSession()?.role === "OWNER";
  const [data, setData] = useState<Data | null>(null);
  const [draft, setDraft] = useState<Schedule | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () => fetch("/api/vision/schedule", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then((d: Data | null) => {
    if (!d) return;
    setData(d);
    setDraft(d.schedule.enabled || Object.keys(d.schedule.cameras).length ? d.schedule : { ...d.schedule, quietStart: "19:00", quietEnd: "05:30" });
  }).catch(() => {});
  useEffect(() => { void load(); }, []);
  if (!data || !draft) return null;

  const included = (name: string) => Boolean(draft.cameras[name]);
  const setCamera = (camera: Camera, plan: CameraPlan | null) => {
    const next = { ...draft.cameras };
    if (plan) next[camera.name] = plan; else delete next[camera.name];
    setDraft({ ...draft, cameras: next });
  };
  async function save(next: Schedule) {
    setSaving(true); setMessage("");
    try {
      const r = await fetch("/api/vision/schedule", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not save.");
      setMessage(next.enabled ? "Saved. The cameras will be checked automatically." : "Saved. Automatic checks are off; past results stay.");
      await load();
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not save."); }
    finally { setSaving(false); }
  }
  function toggle(on: boolean) {
    if (!draft) return;
    let next: Schedule = { ...draft, enabled: on };
    // Switching on with nothing chosen: include every camera that has a pen, with the defaults.
    if (on && !Object.keys(next.cameras).length) {
      const withPen = cameras.filter(c => c.pen).slice(0, data?.plan.limits.maxCameras ?? 1);
      next = { ...next, cameras: Object.fromEntries(withPen.map(c => [c.name, DEFAULT_PLAN(c, data?.plan.limits.minIntervalHours)])) };
    }
    setDraft(next);
    if (!on || Object.keys(next.cameras).length) void save(next);
  }

  const blockers = [
    !data.ready.vision && "The server has no vision key yet (OPENROUTER_API_KEY, ANTHROPIC_API_KEY or OPENAI_API_KEY), so pictures cannot be analysed.",
    !data.ready.cameras && "Camera inspections are switched off on the server (FLOCKENCE_CAMERA_VISION).",
    draft.enabled && data.state.lastRoundAt === null && "Waiting for the first automatic round. If nothing happens within 15 minutes, the server timer is not installed yet (ops/systemd/enable-vision-rounds.sh).",
    draft.enabled && data.state.lastRoundAt !== null && !data.ready.timer && "No automatic round in the last 30 minutes: the server timer may have stopped.",
  ].filter(Boolean) as string[];

  return <section className="section card vision-auto" aria-labelledby="vision-auto-title">
    <div className="section-head">
      <div><div className="hero-kicker">Hands-free</div><h3 id="vision-auto-title">Automatic inspections</h3>
        <p>Flockence checks your cameras on a timer, uses your flock records (age, live birds, deaths, the daily check), counts the birds it can see, and puts the result on the dashboard. When the farm is linked to Oriya, the result is also sent there for the WhatsApp message.</p></div>
      <label className="vision-auto-switch"><input type="checkbox" checked={draft.enabled} disabled={saving || !data.plan.limits.automatic} onChange={e => toggle(e.target.checked)} /> <strong>{draft.enabled ? "On" : "Off"}</strong></label>
    </div>
    <p className="vision-auto-plan-line">
      <strong>{data.plan.label} plan:</strong>{" "}
      {data.plan.limits.automatic
        ? `up to ${data.plan.limits.maxCameras} camera${data.plan.limits.maxCameras === 1 ? "" : "s"}, each at most every ${data.plan.limits.minIntervalHours} hour${data.plan.limits.minIntervalHours === 1 ? "" : "s"}, ${data.plan.limits.dailyCap} automatic check${data.plan.limits.dailyCap === 1 ? "" : "s"} a day`
        : "automatic checks are not included"}
      {" · "}{data.usage.manual} of {data.plan.limits.manualPerMonth} hand-started inspections used this month
      {data.plan.name !== "PREMIUM" && <> · <a href="/settings/plan">More with Premium</a></>}
    </p>
    {blockers.map(b => <p key={b} className="notice" role="status">{b}</p>)}

    <ul className="vision-auto-cameras">{cameras.map(camera => {
      const plan = draft.cameras[camera.name];
      const st = data.state.cameras[camera.name];
      return <li key={camera.name} className="vision-auto-camera">
        <label className="vision-auto-include"><input type="checkbox" checked={included(camera.name)} disabled={!camera.pen}
          onChange={e => setCamera(camera, e.target.checked ? DEFAULT_PLAN(camera, data.plan.limits.minIntervalHours) : null)} />
          <span><strong>{camera.name}</strong><small>{camera.pen ? penLabel(camera.pen.name) : "Assign a pen above first"}</small></span></label>
        {plan && <span className="vision-auto-plan">
          <select aria-label={`How often for ${camera.name}`} value={plan.everyHours} onChange={e => setCamera(camera, { ...plan, everyHours: Number(e.target.value) })}>
            {data.options.intervals.map(h => <option key={h} value={h}>{h === 1 ? "Every hour" : h === 24 ? "Once a day" : `Every ${h} hours`}</option>)}
          </select>
          {camera.liveSampling && <select aria-label={`Type for ${camera.name}`} value={plan.mode} onChange={e => setCamera(camera, { ...plan, mode: e.target.value as "video" | "still" })}>
            <option value="video">Short live video (best)</option><option value="still">Single picture (less battery)</option>
          </select>}
          <label className="check-line vision-egg-toggle"><input type="checkbox" checked={plan.eggs === true} onChange={e => setCamera(camera, { ...plan, eggs: e.target.checked })} /> Watch for eggs</label>
        </span>}
        {st?.lastRunAt && <span className={"vision-auto-status" + (st.needsAttention ? " is-warn" : "")}>
          {st.needsAttention ? `Needs attention: ${st.lastMessage}` : st.lastResult === "ok"
            ? `Last check ${when(st.lastRunAt)}: ${st.lastMessage || "done"}${(st.birdsVisible ?? st.oriya?.birdsVisible) != null ? ` · about ${st.birdsVisible ?? st.oriya?.birdsVisible} birds in view` : ""}${st.oriya?.sent ? ` · sent to Oriya${st.oriya.whatsapp ? " (WhatsApp sent)" : ""}` : ""}${plan?.eggs && st.eggs != null ? ` · ${st.eggs} egg${st.eggs === 1 ? "" : "s"} in view${st.cracked ? ` (${st.cracked} may be cracked)` : ""}` : ""}`
            : `Last try ${when(st.lastRunAt)} failed: ${st.lastMessage}`}
          {st.questions?.length ? <em> Question: {st.questions[0]}</em> : null}
        </span>}
      </li>;
    })}</ul>

    <label className="vision-auto-recordings"><input type="checkbox" checked={Boolean(draft.recordings)} onChange={e => setDraft({ ...draft, recordings: e.target.checked })} />
      {" "}Also check saved recordings across the day (night, morning, midday, afternoon, evening), within the same daily limit</label>
    {draft.recordings && data.recordings?.missing && Object.entries(data.recordings.missing).some(([, parts]) => parts.length > 0) && <p className="muted">
      No recording in the last 24 hours for: {Object.entries(data.recordings.missing).filter(([, parts]) => parts.length).map(([cam, parts]) => `${cam} (${parts.join(", ")})`).join("; ")}. Those parts of the day could not be checked.
    </p>}

    {Object.values(draft.cameras).some(c => c.eggs) && <EggWatchSettings egg={draft.eggWatch ?? EGG_DEFAULT} onChange={(eggWatch) => setDraft({ ...draft, eggWatch })} />}

    <HeatWatchSettings heat={draft.heat ?? HEAT_DEFAULT} cameras={Object.keys(draft.cameras).length} hotHours={data?.heatHours ?? null} onChange={(heat) => setDraft({ ...draft, heat })} />

    <details className="vision-auto-more"><summary>More options</summary>
      <div className="grid2">
        <label>Quiet from<input type="time" value={draft.quietStart} onChange={e => setDraft({ ...draft, quietStart: e.target.value })} /></label>
        <label>Quiet until<input type="time" value={draft.quietEnd} onChange={e => setDraft({ ...draft, quietEnd: e.target.value })} /></label>
        <label>Most checks a day (all cameras)<input type="number" min={1} max={96} value={draft.dailyCap} onChange={e => setDraft({ ...draft, dailyCap: Number(e.target.value) })} /></label>
        <label>Keep automatic pictures (days)<input type="number" min={1} max={365} value={draft.keepDays} onChange={e => setDraft({ ...draft, keepDays: Number(e.target.value) })} /></label>
      </div>
      <p className="muted">No checks run in quiet hours (leave both empty to check around the clock). Each check is one paid analysis and wakes a Blink camera, which uses its battery. Old automatic pictures are deleted; their written results stay.</p>
    </details>

    <div className="actions">
      {isOwner ? <button type="button" className="button button-primary" disabled={saving} onClick={() => void save(draft)}>{saving ? "Saving…" : "Save"}</button>
        : <span className="muted">Only the farm owner can change the automatic schedule.</span>}
      {draft.enabled && <span className="muted">About {data.perDay} check{data.perDay === 1 ? "" : "s"} a day · {data.state.runsToday} so far today · {data.usage.automatic} this month</span>}
      {message && <span role="status">{message}</span>}
    </div>
  </section>;
}

/**
 * Heat watch: in the hottest hours (often 11:00 to 14:00 in the tropics) or whenever the house or outside reaches a set
 * temperature, the scheduled cameras are checked more often and each check looks for heat stress. A hot spell also
 * overrides quiet hours. Extra checks have their own daily allowance, within the plan.
 */
/** Egg watch: shown once a camera has "Watch for eggs" on. Two numbers, as buttons. */
function EggWatchSettings({ egg, onChange }: { egg: EggWatch; onChange: (e: EggWatch) => void }) {
  return <fieldset className="vision-heat vision-eggs">
    <legend><strong>Egg watch</strong></legend>
    <p className="muted">Cameras with &quot;Watch for eggs&quot; count the eggs they can see at each check. You get a message when eggs are seen in two checks in a row, one reminder if they are still there later, and nothing more until they are picked up. Eggs inside covered nest boxes cannot be seen. Needs the bird counter with the egg model.</p>
    <div className="heat-every" role="radiogroup" aria-label="Eggs before a message">
      <span>Message at</span>
      <div className="heat-every-chips">
        {[1, 3, 6, 10, 15, 20].map((n) => <button key={n} type="button" role="radio" aria-checked={egg.minEggs === n} className={`heat-chip${egg.minEggs === n ? " on" : ""}`} onClick={() => onChange({ ...egg, minEggs: n })}>{n} egg{n === 1 ? "" : "s"}</button>)}
      </div>
    </div>
    <div className="heat-every" role="radiogroup" aria-label="Remind after">
      <span>Remind after</span>
      <div className="heat-every-chips">
        {[1, 2, 3, 4, 6, 8].map((h) => <button key={h} type="button" role="radio" aria-checked={egg.remindHours === h} className={`heat-chip${egg.remindHours === h ? " on" : ""}`} onClick={() => onChange({ ...egg, remindHours: h })}>{h} h</button>)}
      </div>
    </div>
  </fieldset>;
}

function HeatWatchSettings({ heat, cameras, hotHours, onChange }: { heat: HeatWatch; cameras: number; hotHours: HotHours | null; onChange: (h: HeatWatch) => void }) {
  const set = (patch: Partial<HeatWatch>) => onChange({ ...heat, ...patch });
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const window = heat.hotStart && heat.hotEnd ? ((toMin(heat.hotEnd) - toMin(heat.hotStart) + 1440) % 1440) : 0;
  const extra = Math.min(heat.extraPerDay, Math.floor(window / heat.everyMinutes) * cameras);
  // Tap the first hot hour, then the last: the strip is the farm's day, coloured by how often each hour got hot.
  const [picking, setPicking] = useState<number | null>(null);
  const clock = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;
  const startH = heat.hotStart ? Number(heat.hotStart.slice(0, 2)) : null;
  const endH = heat.hotEnd ? Number(heat.hotEnd.slice(0, 2)) : null;
  const inside = (h: number) => startH !== null && endH !== null && (startH < endH ? h >= startH && h < endH : h >= startH || h < endH);
  const tap = (h: number) => {
    if (picking === null) { setPicking(h); set({ hotStart: clock(h), hotEnd: clock(h + 1) }); return; }
    const [a, b] = h >= picking ? [picking, h] : [h, picking];
    setPicking(null);
    set({ hotStart: clock(a), hotEnd: clock(b + 1) });
  };
  const share = (h: number) => hotHours?.shareByHour?.[h] ?? 0;
  const suggested = hotHours?.hotStart && hotHours.hotEnd && (hotHours.hotStart !== heat.hotStart || hotHours.hotEnd !== heat.hotEnd) ? hotHours : null;
  return <fieldset className="vision-heat vision-heat-watch">
    <legend><label className="check-line"><input type="checkbox" checked={heat.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> <strong>Heat watch</strong></label></legend>
    <p className="muted">Check the birds more often when it is hot, and look for heat stress: panting, wings held out, crowding at water and fans, birds lying flat.</p>
    {heat.enabled && <>
      <div className="heat-hours">
        <div className="heat-hours-head">
          <strong>Hot hours {heat.hotStart && heat.hotEnd ? `${heat.hotStart}–${heat.hotEnd}` : "not set"}</strong>
          <span className="muted">{picking !== null ? "Now tap the last hot hour." : "Tap the first hot hour, then the last."}</span>
        </div>
        <div className="heat-hours-strip" role="group" aria-label="Hot hours of the day">
          {Array.from({ length: 24 }, (_, h) => (
            <button key={h} type="button" className={`heat-hour${inside(h) ? " on" : ""}${picking === h ? " picking" : ""}`}
              style={{ "--heat-share": share(h) } as React.CSSProperties}
              aria-pressed={inside(h)} aria-label={`${clock(h)}${hotHours ? `, hot on ${Math.round(share(h) * 100)}% of days` : ""}`}
              title={hotHours ? `${clock(h)}: hot on ${Math.round(share(h) * 100)}% of days` : clock(h)} onClick={() => tap(h)}>
              <span>{h % 3 === 0 ? h : ""}</span>
            </button>
          ))}
        </div>
        <div className="heat-hours-foot">
          {hotHours
            ? <span className="muted">Shading: how often each hour reached heat alert in your pens over the last {hotHours.days} days.</span>
            : <span className="muted">After a week of pen thermometer readings, the shading shows your own hottest hours.</span>}
          {suggested && <button type="button" className="secondary" onClick={() => set({ hotStart: suggested.hotStart!, hotEnd: suggested.hotEnd! })}>Use my thermometers: {suggested.hotStart}–{suggested.hotEnd}</button>}
        </div>
      </div>
      <div className="heat-every" role="radiogroup" aria-label="Check every">
        <span>Check every</span>
        <div className="heat-every-chips">
          {[15, 20, 30, 60, 90, 120].map((m) => <button key={m} type="button" role="radio" aria-checked={heat.everyMinutes === m} className={`heat-chip${heat.everyMinutes === m ? " on" : ""}`} onClick={() => set({ everyMinutes: m })}>{m < 60 ? `${m} min` : `${m / 60} h`}</button>)}
        </div>
      </div>
      <div className="vision-heat-grid">
        <label>Also whenever it reaches (°C)<input type="number" min={20} max={45} step={0.5} value={heat.triggerC ?? ""} placeholder="No trigger" onChange={(e) => set({ triggerC: e.target.value === "" ? null : Number(e.target.value) })} /></label>
        <label>Measured<select value={heat.source} onChange={(e) => set({ source: e.target.value as HeatWatch["source"] })}><option value="EITHER">In the house or outside</option><option value="HOUSE">In the house (sensors)</option><option value="OUTSIDE">Outside (weather)</option></select></label>
        <label>Extra heat checks a day (at most)<input type="number" min={0} max={72} value={heat.extraPerDay} onChange={(e) => set({ extraPerDay: Number(e.target.value) })} /></label>
      </div>
      <label className="check-line"><input type="checkbox" checked={heat.useForecast !== false} onChange={(e) => set({ useForecast: e.target.checked })} /> Also whenever the heat forecast says alert or worse for a pen, day or night</label>
      <p className="muted">About {extra} extra check{extra === 1 ? "" : "s"} on a normal day in the hot hours, more on hot days, never more than {heat.extraPerDay}. A hot spell (the temperature trigger or the heat forecast) also checks during quiet hours. House temperature comes from your connected sensors; outside temperature from the weather at your farm&apos;s pinned location. Each check is a paid analysis and wakes a Blink camera, which uses its battery; your plan&apos;s limits still apply.</p>
    </>}
  </fieldset>;
}
