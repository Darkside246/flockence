"use client";

import { formatDateTime, NOT_KNOWN } from "@/lib/ds-format.mjs";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { OVERVIEW_TIERS, overviewKpis, sectionOf } from "@/lib/overview-layout.mjs";
import { FarmBriefing } from "@/components/farm-briefing";
import { useSession } from "@/components/auth-gate";
import { Nav } from "@/components/nav";
import { TaskPanel } from "@/components/task-panel";
import { CameraWall, type CameraWallStatus } from "@/components/camera-wall";
import { EnvWidgets } from "@/components/env-widgets";
import { SensorBoard } from "@/components/sensor-board";
import { ProductionPanels } from "@/components/production-panels";
import { FlockTimeline } from "@/components/flock-timeline";
import { DashboardHero, type HeroChip } from "@/components/dashboard-hero";
import { CxIcon } from "@/components/cx-icons";
import { CollapsibleSection, CollapseAllControls } from "@/components/collapsible-section";
import { Sparkline } from "@/components/charts";
import { TREND_FOR_CARD, trendLabel, type TrendPoint } from "@/lib/overview-trends.mjs";

type Dashboard={feedInStoreKg?:number|null;eggsToday?:{total:number;saleable:number;collections:number}|null;liveBirds:number;liveBirdsUnavailable?:string[];liveBroilerBirds:number;liveLayerBirds:number;activeBroilerFlocks:number;activeLayerFlocks:number;activeBatches:number;mortalityCount:number;mortalityRate:number|null;salesTotal:number;cashCollected:number;expenseTotal:number;inventoryValue:number;householdValue:number;economicProfit:number;farmScore:number;alerts:string[]};
type WeatherState={configured:boolean;reason?:string;weather?:{location:{name:string};current:{tempC:number;feelsLikeC:number;humidityPercent:number;windKph:number;condition:string;heatRisk:"LOW"|"WATCH"|"HIGH"};heatAdvice:string;forecast:{time:string;tempC:number;humidityPercent:number;rainChancePercent:number;heatRisk:"LOW"|"WATCH"|"HIGH"}[]}};
type LifecycleRow={batch:{id:string;name:string;status:string};lifecycle:{ageDays:number;ageWeeks:number;daysToAgeTarget:number;ageTargetDate:string;projectedWeightDate:string|null;adgKgPerDay:number|null;weightReady:boolean;recommendation:string;isBeyondSixWeeks:boolean};latestDailyCheck:any;withdrawalBlocked:boolean;withdrawalBlockers:any[]};
type Procurement={feed:{onHandEstimateKg:number|null;onHandProblem?:string|null;averageDailyUsageKg:number;projectedNeedToAgeTargetKg:number;safetyStockKg:number;reorderRecommendationKg:number|null;reorderRecommended:boolean|null};generatedAt?:string;method?:{version:string;inputs:{flocks:number;window:string;flocksWithUnrecordedDays:{name:string;daysRecorded:number}[]};assumptions:string[];limitations:string[]}}; type ActionQueue={actions:{id:string;priority:"URGENT"|"HIGH"|"MODERATE"|"LOW";title:string;detail:string;href:string;dueAt?:string|null}[];openActionCount:number};
type DailyRound={date:string;coverage:{activeFlocks:number;recordedFlocks:number;missingFlocks:number};totals:{liveBirdsWithChecks:number;feedKg:number;waterLiters:number;waterToFeedRatio:number|null;mortalityCount:number;mortalityRecords:number;sentToProcessor:number;slaughtered:number;condemned:number;slaughterRecords:number;heatWelfareFlags:number;withdrawalHolds:number};flocks:{id:string;name:string;productionType:string|null;species:string;checkedToday:boolean;liveCount:number|null;feedKg:number|null;waterLiters:number|null;waterToFeedRatio:number|null;feedKgPerLiveBird:number|null;waterLitersPerLiveBird:number|null;avgWeightKg:number|null;temperatureC:number|null;humidityPercent:number|null;ammoniaPpm:number|null;litterCondition:string|null;pantingObserved:boolean;wingSpreadingObserved:boolean;notes:string|null;withdrawalHold:boolean;withdrawalProducts:string[]}[]};
const money=(n:number)=>new Intl.NumberFormat("en-BB",{style:"currency",currency:"BBD"}).format(n/100);

function Icon({name}:{name:string}){const paths:Record<string,string>={bell:"M6 8a2 2 0 0 1 4 0c0 3 1 3 2 4H4c1-1 2-1 2-4ZM5 14h6",search:"M11 11 15 15M6.8 11.5a4.7 4.7 0 1 1 0-9.4 4.7 4.7 0 0 1 0 9.4",plus:"M8 3v10M3 8h10",bird:"M3 9c0-3 2-5 5-5 2 0 4 1 5 3v2H9l-1 3H5v-3H3V9Z",eggs:"M8 2.2c-2.2 0-4.6 3.8-4.6 7.1A4.6 4.6 0 0 0 8 13.8a4.6 4.6 0 0 0 4.6-4.5C12.6 6 10.2 2.2 8 2.2Z",package:"M2.5 5 8 2l5.5 3v6L8 14l-5.5-3zM2.5 5 8 8l5.5-3M8 8v6",feed:"M3 5h10v7H3zM5 3h6v2H5zM5 12v2M11 12v2",money:"M3 4h10v8H3zM5 8a3 3 0 0 1 6 0 3 3 0 0 1-6 0Z"};return <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]??paths.bird}/></svg>}

const quick=[
  ["plus","New batch","Start a production flock","/batches#new"],
  ["bird","Record mortality","Log birds lost today","/operations"],
  ["feed","Add feed","Purchase or usage entry","/finances#feed"],
  ["money","Record sale","Chicken, parts or customer sale","/finances#sale"],
  ["eggs","Record eggs","Enter and grade today’s layer collection","/layers"],
  ["package","Pack eggs","Turn graded stock into carton lots","/layers/packing"]
] as const;
/** Quick actions that only a farm with layers needs. */
const LAYER_ACTIONS = new Set<string>(["Record eggs", "Pack eggs"]);

/**
 * Directive §26 on Feed buying: the projected need is labelled a forecast, unrecorded days that pull it down are said
 * out loud, and how it was worked out is one click away.
 */
function FeedForecastNote({ generatedAt, method }: { generatedAt?: string; method: NonNullable<Procurement["method"]> }) {
  const gaps = method.inputs.flocksWithUnrecordedDays;
  return <div className="forecast-note">
    <p className="muted"><span className="ds-chip plain">Forecast</span> Projected need and suggested reorder are forecasts from recorded feed use, not stock counts.</p>
    {gaps.length > 0 && <p className="muted" role="note">Feed not recorded every day this week for {gaps.map(g => `${g.name} (${g.daysRecorded} of 7 days)`).join(", ")}. Those days count as no feed, so the need shown is too low.</p>}
    <details>
      <summary>How this forecast was made</summary>
      <dl className="forecast-method">
        <div><dt>Made</dt><dd>{generatedAt ? formatDateTime(generatedAt) : NOT_KNOWN}</dd></div>
        <div><dt>From</dt><dd>Feed put out to {method.inputs.flocks} active flock{method.inputs.flocks === 1 ? "" : "s"} over the {method.inputs.window}, less feed taken back</dd></div>
        <div><dt>Method</dt><dd>7-day average × days ahead ({method.version})</dd></div>
      </dl>
      <p className="muted">Assumes:</p><ul className="muted">{method.assumptions.map(a => <li key={a}>{a}</li>)}</ul>
      <p className="muted">Limits:</p><ul className="muted">{method.limitations.map(l => <li key={l}>{l}</li>)}</ul>
    </details>
  </div>;
}

export default function Home(){
  const session = useSession();
  const hidden = new Set(session?.dashboardHidden ?? []);
  const show = (id: string) => !hidden.has(id);
  // Each farm sees its own operation type (owner, 4 Dec 2026; lib/farm-production.mjs). Unknown shows both.
  const production = { broilers: session?.production?.broilers !== false, layers: session?.production?.layers !== false };
  const quickShown = quick.filter(([, title]) => production.layers || !LAYER_ACTIONS.has(title));
  const[data,setData]=useState<Dashboard|null>(null); const[weather,setWeather]=useState<WeatherState|null>(null); const[lifecycle,setLifecycle]=useState<LifecycleRow[]>([]); const[procurement,setProcurement]=useState<Procurement|null>(null); const[actionQueue,setActionQueue]=useState<ActionQueue|null>(null); const[dailyRound,setDailyRound]=useState<DailyRound|null>(null);
  // Trend lines under the key figures: loaded after the main figures, only when the key figures are shown.
  const[trends,setTrends]=useState<Record<string,TrendPoint[]>|null>(null);
  useEffect(()=>{
    const need=(...ids:string[])=>ids.some(show);
    // Main figures first; the browser only runs a few requests at once, so the rest wait until these are back.
    const first:Promise<unknown>[]=[];
    if(need("kpis","production","flow","money","alerts","hero","advanced")) first.push(fetch("/api/dashboard").then(async r=>{if(!r.ok)throw new Error("Dashboard unavailable");return r.json()}).then(setData).catch(()=>setData(null)));
    if(need("environment","production","round")) first.push(fetch("/api/daily-round").then(r=>r.json()).then(setDailyRound).catch(()=>setDailyRound(null)));
    void Promise.allSettled(first).then(()=>{
      if(need("money","hero")) fetch("/api/weather").then(r=>r.json()).then(setWeather).catch(()=>setWeather({configured:false,reason:"Weather unavailable"}));
      if(need("production","timeline","tasks")) fetch("/api/lifecycle").then(r=>r.json()).then(setLifecycle).catch(()=>setLifecycle([]));
      if(need("procurement","tasks")) fetch("/api/procurement").then(r=>r.json()).then(setProcurement).catch(()=>setProcurement(null));
      if(need("kpis")) fetch("/api/overview/trends",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(setTrends).catch(()=>setTrends(null));
      if(need("actions")) fetch("/api/action-queue").then(r=>r.json()).then(setActionQueue).catch(()=>setActionQueue(null));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const[camStatus,setCamStatus]=useState<CameraWallStatus>({state:"loading",count:0});
  const checked=(dailyRound?.flocks??[]).filter(f=>f.checkedToday);
  const avgOf=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
  const envTemp=avgOf(checked.filter(f=>f.temperatureC!=null).map(f=>f.temperatureC as number));
  const envHum=avgOf(checked.filter(f=>f.humidityPercent!=null).map(f=>f.humidityPercent as number));
  const ammoniaReadings=checked.filter(f=>f.ammoniaPpm!=null).map(f=>f.ammoniaPpm as number);
  const envAmmonia=ammoniaReadings.length?Math.max(...ammoniaReadings):null;
  const mortality=data?.mortalityRate==null?null:data.mortalityRate*100;
  const sales=data?.salesTotal??0;
  const costs=data?.expenseTotal??0;
  const inventory=data?.inventoryValue??0;
  const maxFinancial=Math.max(sales,costs,inventory,1);
  const donutDeg=mortality==null?0:Math.max(0,Math.min(360,mortality/10*360));
  const livePct=data?.liveBirds && data.activeBatches ? 100 : 0;
  const lossPct=data?.mortalityCount ? Math.min(100,(data.mortalityCount/Math.max(data.liveBirds+data.mortalityCount,1))*100) : 0;
  const stockPct=data?.inventoryValue ? Math.min(100,data.inventoryValue/maxFinancial*100) : 0;
  const salesPct=data?.salesTotal ? Math.min(100,data.salesTotal/maxFinancial*100) : 0;
  const heroChips:HeroChip[]=[
    {label:`Farm data ${data?"connected":"unavailable"}`,tone:data?"ok":"warn"},
    {label:camStatus.state==="loading"?"Cameras checking":camStatus.state==="unavailable"?"Cameras unavailable":camStatus.count?`${camStatus.count} camera${camStatus.count===1?"":"s"} connected`:"No cameras connected",tone:camStatus.state==="ready"?(camStatus.count?"ok":"off"):camStatus.state==="loading"?"off":"warn"},
    {label:`Weather ${weather?.configured?"online":"not set up"}`,tone:weather?.configured?"ok":"off"},
    {label:"Sensors not connected",tone:"off"},
  ];
  const kpiCards=overviewKpis(data);
  const priorityTone=(p:string)=>p==="URGENT"?"danger":p==="HIGH"?"warn":p==="MODERATE"?"info":"plain";
  // Farm overview (directive §40, Phase 8): the same sections, figures and wording as before, in the §40 order:
  // heading and quick actions, 4-6 key figures, needs attention, production, active flocks, then grouped details
  // (lib/overview-layout.mjs). Each section still follows the owner's dashboard choices (show()).
  const blocks: Record<string, ReactNode> = {
    "briefing": <div className="dash-cell"><FarmBriefing/></div>,
    "actions": (<section className="card dash-cell"><div className="section-head"><div><div className="hero-kicker">Action queue</div><h3>What needs attention first?</h3><p>Calculated from flock records, health, harvest timing, weather, open orders and cold-chain checks.</p></div><span className="badge">{actionQueue?.openActionCount??"—"} OPEN</span></div>{actionQueue?.actions?.length?<ul className="dash-list">{actionQueue.actions.slice(0,10).map(action=><li key={action.id}><a href={action.href}><span className="dash-list-main"><strong>{action.title}</strong><span>{action.detail}</span></span><span className="dash-list-side"><span className={`ds-chip ${priorityTone(action.priority)}`}>{action.priority}</span><small>{action.dueAt?new Date(action.dueAt).toLocaleDateString():"Now"}</small></span></a></li>)}</ul>:<div className="empty"><strong>Nothing urgent is calculated right now.</strong><span>Continue the normal farm round and keep your daily records current.</span></div>}</section>),
    "alerts": data?.alerts?.length ? <section className="card alert-card dash-wide"><div className="section-head"><div><div className="hero-kicker">Needs attention</div><h3>Operations alerts</h3><p>Generated from current recorded farm data.</p></div><span className="badge">{data.alerts.length} OPEN</span></div><div className="alert-list">{data.alerts.map(a=><div className="alert-row" key={a}><div className="alert-icon">!</div><div><strong>{a}</strong><span>Review the related operation record.</span></div><span className="alert-arrow">→</span></div>)}</div></section> : null,
    "round": (<section className="card dash-wide">
          <div className="section-head">
            <div><div className="hero-kicker">Daily farm round</div><h3>What has been recorded today?</h3><p>{dailyRound ? dailyRound.date + " · one pass across the active flock records" : "Loading today's farm-round data."}</p></div>
            <a className="button" href="/operations">Open daily check →</a>
          </div>
          {!dailyRound ? <div className="empty"><strong>Daily round data is not available yet.</strong><span>Open Operations to record the first flock check.</span></div> :
          <>
            <dl className="dash-figures">
              <div><dt>Round coverage</dt><dd>{dailyRound.coverage.recordedFlocks}/{dailyRound.coverage.activeFlocks}</dd><small>{dailyRound.coverage.missingFlocks === 0 ? "All active flocks checked" : dailyRound.coverage.missingFlocks + " flock(s) still missing"}</small></div>
              <div><dt>Feed used</dt><dd>{dailyRound.totals.feedKg.toFixed(1)} kg</dd><small>{dailyRound.totals.liveBirdsWithChecks > 0 ? (dailyRound.totals.feedKg / dailyRound.totals.liveBirdsWithChecks * 1000).toFixed(1) + " g per checked bird" : "Live bird count not recorded"}</small></div>
              <div><dt>Water used</dt><dd>{dailyRound.totals.waterLiters.toFixed(1)} L</dd><small>{dailyRound.totals.waterToFeedRatio == null ? "Feed and water coverage incomplete" : dailyRound.totals.waterToFeedRatio.toFixed(2) + " L per kg feed"}</small></div>
              <div><dt>Mortality today</dt><dd>{dailyRound.totals.mortalityCount.toLocaleString()}</dd><small>{dailyRound.totals.mortalityRecords} mortality record(s)</small></div>
              <div><dt>Heat / welfare flags</dt><dd>{dailyRound.totals.heatWelfareFlags}</dd><small>Panting or wing spreading recorded</small></div>
              <div><dt>Withdrawal holds</dt><dd>{dailyRound.totals.withdrawalHolds}</dd><small>Treatments affecting today&apos;s harvest safety</small></div>
            </dl>
            {dailyRound.flocks.length > 0 && <div className="ds-table-wrap dash-table"><table className="ds-table">
              <thead><tr><th scope="col">Flock</th><th scope="col">Today&apos;s check</th><th scope="col" className="num">Birds</th><th scope="col">Feed · water</th><th scope="col">Temp · RH</th></tr></thead>
              <tbody>{dailyRound.flocks.map(row=><tr key={row.id}>
                <th scope="row"><strong>{row.name}</strong><small>{row.productionType === "LAYER" || row.species.toUpperCase() === "LAYER" ? "Layer" : "Broiler / meat"}</small>
                  {row.withdrawalHold && <span className="notice notice-danger" role="alert">Withdrawal hold: {row.withdrawalProducts.join(", ")}</span>}
                  {(row.pantingObserved || row.wingSpreadingObserved) && <span className="notice" role="status">Welfare signs recorded: {row.pantingObserved ? "panting" : ""}{row.pantingObserved && row.wingSpreadingObserved ? " and " : ""}{row.wingSpreadingObserved ? "wing spreading" : ""}.</span>}
                </th>
                <td><span className={`ds-chip ${row.checkedToday ? "ok" : "warn"}`}>{row.checkedToday ? "Daily check recorded" : "Daily check missing"}</span></td>
                <td className="num">{row.liveCount == null ? "—" : row.liveCount.toLocaleString()} birds</td>
                <td>{row.feedKg == null ? "Feed not recorded" : row.feedKg.toFixed(1) + " kg feed"}{row.waterLiters == null ? " · Water not recorded" : " · " + row.waterLiters.toFixed(1) + " L water"}</td>
                <td>{row.temperatureC == null ? "Temp not recorded" : row.temperatureC.toFixed(1) + "°C"} · {row.humidityPercent == null ? "RH not recorded" : row.humidityPercent.toFixed(0) + "% RH"}</td>
              </tr>)}</tbody>
            </table></div>}
            <p className="muted dash-note">These values are recorded observations. The dashboard does not invent feed, water, temperature, mortality or bird counts when the farm has not recorded them.</p>
          </>
          }
        </section>),
    "environment": (<section className="cx-section dash-wide">
          <div className="cx-section-head"><div><div className="hero-kicker">Environment</div><h3>Today&apos;s house conditions</h3><p>{dailyRound?`Recorded in today's flock checks · ${dailyRound.coverage.recordedFlocks} of ${dailyRound.coverage.activeFlocks} flocks checked`:"Loading today's recorded readings."}</p></div><a className="button" href="/operations">Daily check →</a></div>
          <EnvWidgets temperatureC={envTemp} humidityPercent={envHum} ammoniaPpm={envAmmonia} feedKg={dailyRound&&dailyRound.coverage.recordedFlocks>0?dailyRound.totals.feedKg:null} waterLiters={dailyRound&&dailyRound.coverage.recordedFlocks>0?dailyRound.totals.waterLiters:null} waterToFeedRatio={dailyRound?.totals.waterToFeedRatio??null} flocksReporting={dailyRound?.coverage.recordedFlocks??0} flocksActive={dailyRound?.coverage.activeFlocks??0} />
        </section>),
    "production": (<section className="cx-section dash-wide">
          <div className="cx-section-head"><div><div className="hero-kicker">Production</div><h3>{production.broilers && production.layers ? "Broilers and layers" : production.layers ? "Layers" : "Broilers"}</h3><p>Current flock totals and recorded production.</p></div></div>
          <ProductionPanels data={data} flocks={dailyRound?.flocks??[]} lifecycle={lifecycle as never} broilers={production.broilers} layers={production.layers} />
        </section>),
    "flow:data": <div className="card chart-card dash-cell" data-min="standard"><div className="section-head"><div><div className="hero-kicker">Recorded operations</div><h3>Farm data flow</h3><p>Only measures already recorded in Flockence are shown.</p></div><select className="select-pill" defaultValue="current" aria-label="Farm"><option value="current">Current farm</option></select></div>{data ? <div className="pipeline">{[["Live birds",livePct],["Losses",lossPct],["Inventory",stockPct],["Sales",salesPct]].map(([label,height])=><div className="pipe-col" key={String(label)}><strong>{label==="Live birds"?data.liveBirds:label==="Losses"?data.mortalityCount:label==="Inventory"?money(inventory):money(sales)}</strong><div className={`pipe-bar${Number(height)===0?" muted":""}`} style={{height:`${Math.max(10,Number(height))}%`}}/><span>{label}</span></div>)}</div> : <div className="empty-chart"><div><strong>Waiting for recorded farm data</strong><span>Once batches, losses, inventory or sales exist, this view becomes graphical automatically.</span></div></div>}</div>,
    "flow:mortality": <div className="card chart-card dash-cell" data-min="standard"><div className="section-head"><div><div className="hero-kicker">Flock health</div><h3>Mortality monitor</h3><p>Actual recorded mortality only.</p></div><span className="badge">{mortality==null?"NO DATA":"RECORDED"}</span></div><div className="donut-wrap"><div className="donut" style={{background:`conic-gradient(var(--ds-accent) 0deg ${donutDeg}deg, var(--donut-track,#e9eee7) ${donutDeg}deg 360deg)`}}><div className="donut-label"><strong>{mortality==null?"—":mortality.toFixed(1)+"%"}</strong><span>mortality</span></div></div><div className="legend"><div className="legend-row"><span className="legend-left"><i className="legend-dot"/>Live birds</span><strong>{data?.liveBirds?.toLocaleString()??"—"}</strong></div><div className="legend-row"><span className="legend-left"><i className="legend-dot warn"/>Recorded losses</span><strong>{data?.mortalityCount??"—"}</strong></div><div className="legend-row"><span className="legend-left"><i className="legend-dot danger"/>Data basis</span><strong>Actual only</strong></div></div></div></div>,
    "money:economics": <div className="card chart-card dash-cell" data-min="standard"><div className="section-head"><div><div className="hero-kicker">Farm economics</div><h3>Where the money is</h3><p>Sales, operating costs and inventory value from actual records.</p></div><select className="select-pill" defaultValue="actual" aria-label="Data basis"><option value="actual">Actual data</option></select></div><div className="finance-bars"><div className="finance-row"><div className="finance-head"><span>Sales</span><strong>{data?money(sales):"—"}</strong></div><div className="bar-track"><div className="bar-fill" style={{width:`${sales/maxFinancial*100}%`}}/></div></div><div className="finance-row"><div className="finance-head"><span>Economic costs</span><strong>{data?money(costs):"—"}</strong></div><div className="bar-track"><div className="bar-fill cost" style={{width:`${costs/maxFinancial*100}%`}}/></div></div><div className="finance-row"><div className="finance-head"><span>Inventory value</span><strong>{data?money(inventory):"—"}</strong></div><div className="bar-track"><div className="bar-fill inventory" style={{width:`${inventory/maxFinancial*100}%`}}/></div></div></div></div>,
    "money:weather": <div className="card chart-card dash-cell" data-min="standard"><div className="section-head"><div><div className="hero-kicker">Weather + heat watch</div><h3>Outside conditions</h3><p>Weather is an early warning input. House temperature, humidity and airflow remain the operational truth.</p></div><span className="badge">{weather?.configured&&weather.weather?weather.weather.current.heatRisk:"SETUP"}</span></div>{weather?.configured&&weather.weather?<><div className="stats"><div><span>Location</span><strong>{weather.weather.location.name}</strong></div><div><span>Temperature</span><strong>{weather.weather.current.tempC.toFixed(1)}°C</strong></div><div><span>Humidity</span><strong>{weather.weather.current.humidityPercent.toFixed(0)}%</strong></div><div><span>Wind</span><strong>{weather.weather.current.windKph.toFixed(0)} km/h</strong></div></div><p className="muted dash-note">{weather.weather.heatAdvice}</p><div className="finance-bars dash-note">{weather.weather.forecast.slice(0,6).map(h=><div className="finance-row" key={h.time}><div className="finance-head"><span>{new Date(h.time).toLocaleTimeString("en-BB",{hour:"numeric"})}</span><strong>{h.tempC.toFixed(1)}°C · {h.humidityPercent}%</strong></div><div className="bar-track"><div className={`bar-fill ${h.heatRisk==="HIGH"?"cost":h.heatRisk==="WATCH"?"inventory":""}`} style={{width:`${Math.min(100,Math.max(10,h.tempC/40*100))}%`}}/></div></div>)}</div><div className="dash-fine"><p className="muted">Weather source: <a href="https://www.weatherapi.com/" target="_blank" rel="noreferrer">WeatherAPI.com</a></p><p className="muted">Weather information is for general informational purposes only. Forecasts and conditions are probabilistic and may not be accurate for this specific location or time. Do not use this weather data as the sole basis for safety-critical decisions. Consult official meteorological services and relevant authorities where accuracy is critical.</p></div></>:<div className="empty-chart"><div><strong>{weather?.reason||"Weather location not configured"}</strong><span>Pin the farm on the map in Settings → Farm. The provider key stays on the server.</span></div></div>}</div>,
    "procurement": (<section className="card dash-cell" data-min="standard"><div className="section-head"><div><div className="hero-kicker">Procurement</div><h3>Know when to buy feed</h3><p>Estimate from recorded feed purchases, recent usage and active flock demand.</p></div><span className="badge">{procurement?.feed.reorderRecommended==null?(procurement?"CHECK":"OK"):procurement.feed.reorderRecommended?"REORDER":"OK"}</span></div>{procurement?<><div className="stats"><div><span>Estimated feed on hand</span><strong>{procurement.feed.onHandEstimateKg==null?"Not known":procurement.feed.onHandEstimateKg.toFixed(1)+" kg"}</strong></div><div><span>7-day average use</span><strong>{procurement.feed.averageDailyUsageKg.toFixed(1)} kg/day</strong></div><div><span>Projected need</span><strong>{procurement.feed.projectedNeedToAgeTargetKg.toFixed(1)} kg</strong></div><div><span>Suggested reorder</span><strong>{procurement.feed.reorderRecommendationKg==null?"Not known":procurement.feed.reorderRecommendationKg.toFixed(1)+" kg"}</strong></div>{procurement.feed.onHandProblem&&<p className="muted" role="note" style={{gridColumn:"1 / -1"}}>{procurement.feed.onHandProblem}</p>}</div>{procurement.method&&<FeedForecastNote generatedAt={procurement.generatedAt} method={procurement.method}/>}</>:<div className="empty"><strong>Procurement data not ready.</strong><span>Record feed purchases and usage to activate the recommendation.</span></div>}</section>),
    "tasks": <div className="dash-cell dash-tasks"><TaskPanel batches={lifecycle.map(row=>({id:row.batch.id,name:row.batch.name}))}/></div>,
    "cameras": (<section className="cx-section dash-wide"><CameraWall onStatus={setCamStatus} hiddenCameras={session?.dashboardCamerasHidden}/><SensorBoard /></section>),
    // The lifecycle tracks are for broiler flocks (the API returns broilers only), so a layer-only farm does not see them.
    "timeline": production.broilers ? <section className="cx-section dash-wide"><FlockTimeline rows={lifecycle as never}/></section> : null,
    "quickhub": (<section className="card dash-wide"><div className="section-head"><div><div className="hero-kicker">Quick action hub</div><h3>Do the next farm task in a few taps</h3><p>Large targets for fast use in the yard, shed or office.</p></div><a className="button" href="/operations">Open operations →</a></div><div className="quick-hub">{quickShown.map(([icon,title,desc,href])=><a className="quick-action" href={href} key={title}><span className="quick-icon"><Icon name={icon}/></span><span><strong>{title}</strong><span>{desc}</span></span></a>)}</div></section>),
    "loop": <section className="card dash-wide" data-min="standard"><div className="section-head"><div><div className="hero-kicker">Operating loop</div><h3>Two production paths, one farm record</h3><p>Broiler and layer workflows share flock, feed, health, stock and financial records without sharing the wrong production milestones.</p></div></div><div className="loop-paths"><div className="loop-path"><strong>Broilers</strong><div className="flow"><span>CHICKS</span><b>→</b><span>GROWTH</span><b>→</b><span>HARVEST</span><b>→</b><span>PROCESSING</span><b>→</b><span>MEAT STOCK</span><b>→</b><span>SALES</span></div></div><span className="loop-divider" aria-hidden="true"/><div className="loop-path"><strong>Layers</strong><div className="flow"><span>CHICKS</span><b>→</b><span>PULLETS</span><b>→</b><span>LAYING</span><b>→</b><span>COLLECTION</span><b>→</b><span>GRADING</span><b>→</b><span>PACKING</span><b>→</b><span>CARTON LOTS</span><b>→</b><span>SALES</span></div></div></div></section>,
  };
  return <div className="shell">
    <Nav/>
    <main id="main" tabIndex={-1} className="main dash">
      {show("hero") && <DashboardHero chips={heroChips} actions={quickShown} />}
      <p className="guide-note" data-guide-only>Guided view: the essentials and what needs your attention today. Change your view level any time under Appearance.</p>

      {show("kpis") && kpiCards.length > 0 && (<section className="cx-kpis dash-kpis" aria-label="Key farm figures">
        {kpiCards.map(card => <a className="card cx-kpi" href={card.href} key={card.id}><span className="cx-kpi-icon"><CxIcon name={card.icon as never} size={17}/></span><div className="metric-label">{card.label}</div><div className="metric-value">{card.value}</div><div className="cx-foot">{card.foot}</div>{(()=>{const key=TREND_FOR_CARD[card.id];const pts=key?trends?.[key]:undefined;return pts?<Sparkline points={pts} summary={trendLabel(key,pts)}/>:null;})()}</a>)}
      </section>)}

      {OVERVIEW_TIERS.filter(tier => tier.heading).map(tier => {
        const visible = (list: string[]) => list.filter(b => show(sectionOf(b)) && blocks[b] != null && blocks[b] !== false);
        const own = visible(tier.sections);
        const groups = (tier.groups ?? []).map(g => ({ ...g, shown: visible(g.sections) })).filter(g => g.shown.length > 0);
        const advancedHere = tier.id === "details";
        if (!own.length && !groups.length && !advancedHere) return null;
        // Owner, 4 Dec 2026: sections open and close, remembered per person on this device. "Needs attention" never
        // collapses; a closed section renders nothing, so its cameras or charts load only when someone opens it.
        const remember = (id: string) => `flockence.overview.open.${session?.id ?? "me"}.${id}`;
        const grid = (list: string[]) => <div className="dash-grid">{list.map(b => <Fragment key={b}>{blocks[b]}</Fragment>)}</div>;
        const firstCollapsible = tier.id === OVERVIEW_TIERS.find(t => t.collapse && t.collapse !== "never")?.id;
        if (tier.collapse && tier.collapse !== "never" && own.length > 0 && !groups.length) return <Fragment key={tier.id}>
          {firstCollapsible && <CollapseAllControls />}
          <CollapsibleSection className="dash-tier" storageKey={remember(tier.id)} defaultOpen={tier.collapse === "open"} heading={tier.heading} hint={tier.id === "production" ? (production.broilers && production.layers ? tier.hint : production.layers ? "Your egg flocks." : "Your meat flocks.") : tier.hint}>{grid(own)}</CollapsibleSection>
        </Fragment>;
        return <section className="dash-tier" key={tier.id} aria-labelledby={"tier-" + tier.id}>
          <div className="dash-tier-head"><h2 id={"tier-" + tier.id}>{tier.heading}</h2>{tier.hint && <p>{tier.hint}</p>}</div>
          {own.length > 0 && grid(own)}
          {groups.map(g => g.collapse && g.collapse !== "never"
            ? <CollapsibleSection key={g.id} className="dash-group" level={3} storageKey={remember(tier.id + "." + g.id)} defaultOpen={g.collapse === "open"} heading={g.heading} hint={g.hint}>{grid(g.shown)}</CollapsibleSection>
            : <div className="dash-group" key={g.id} role="group" aria-labelledby={"group-" + g.id}>
              <h3 className="dash-group-head" id={"group-" + g.id}>{g.heading}</h3>
              {grid(g.shown)}
            </div>)}
          {advancedHere && <div className="dash-grid">
        <details className="card dash-wide dash-advanced" data-min="advanced" aria-label="Recorded figures in detail">
          <summary><span className="hero-kicker">Advanced</span> <strong>Recorded figures in detail</strong> <span className="muted">Every figure here is read from your records. Nothing is estimated.</span></summary>
          {data ? <div className="ds-table-wrap"><table className="ds-table"><thead><tr><th scope="col">Measure</th><th scope="col" className="num">Value</th><th scope="col">Basis</th></tr></thead><tbody>
            {([["Live birds (all)", data.liveBirds?.toLocaleString(), "Flock ledger: birds placed and added, less recorded losses, sales and moves"+(data.liveBirdsUnavailable?.length ? ". Not included, records do not add up: "+data.liveBirdsUnavailable.join(", ") : "")],["Live broilers", data.liveBroilerBirds?.toLocaleString(), "Broiler flocks"],["Live layers", data.liveLayerBirds?.toLocaleString(), "Layer flocks"],["Active flocks", data.activeBatches?.toString(), "Flocks not closed"],["Recorded losses", data.mortalityCount?.toLocaleString(), "Mortality records"],["Mortality rate", mortality==null?undefined:mortality.toFixed(2)+"%", "Losses against birds placed"],["Sales", money(sales), "Recorded sales"],["Operating costs", money(costs), "Recorded expenses"],["Inventory value", money(inventory), "Stock on hand at cost"],["Feed in store", data.feedInStoreKg==null?undefined:data.feedInStoreKg.toFixed(1)+" kg", "Feed ledger: bought − put out + taken back"],["Eggs collected today", data.eggsToday?data.eggsToday.total.toLocaleString():undefined, "Today's egg collections"],["Operations score", data.farmScore?.toString(), "Composite of mortality, margin, stock turnover, cost control and record keeping"]] as const).filter(r=>r[1]!==undefined&&r[1]!=="").map(([m,v,b])=><tr key={m}><th scope="row">{m}</th><td className="num">{v}</td><td>{b}</td></tr>)}
          </tbody></table></div> : <div className="ds-empty"><strong>Waiting for recorded farm data</strong></div>}
        </details>
          </div>}
        </section>;
      })}
    </main>
  </div>
}
