"use client";
import { formatDate } from "@/lib/ds-format.mjs";

import { useEffect, useState } from "react";
import { Nav } from "@/components/nav";
import { IntelligenceNav } from "@/components/intelligence-operations";
import { LayerPlanning } from "@/components/layer-planning";
import { useSession } from "@/components/auth-gate";
import { LoadState } from "@/components/page-states";
import { loadList, loadStatus } from "@/lib/page-load.mjs";

type Row={batch:any,lifecycle:any};

export default function Planning(){
  const [loaded,setLoaded]=useState<Row[]|null>(null);
  const [error,setError]=useState("");
  const load=async()=>{setError("");setLoaded(null);try{setLoaded(await loadList<Row>("/api/lifecycle","flock plans"))}catch(e){setError(e instanceof Error?e.message:"Your flock plans could not be loaded.")}};
  const rows=loaded??[],status=loadStatus(loaded,error);
  // Owner, 4 Dec 2026: layers and broilers are planned differently (about two years against six-week cycles), and each
  // farm sees its own kinds (lib/farm-production.mjs). Unknown shows both.
  const session=useSession();
  const broilers=session?.production?.broilers!==false, layers=session?.production?.layers!==false;
  useEffect(()=>{if(broilers)void load()},[broilers]);
  return <div className="shell"><header className="topbar"><div className="brand"><div><h1>Production planning</h1><p>{broilers&&layers?"Broiler harvest timing and layer flock plans, from the flock records already in Flockence.":layers?"Each layer flock\u2019s stage, laying rate and replacement dates, from your flock and egg records.":"Daily flock age, weight targets and harvest readiness flow from the batch records already in Flockence."}</p></div></div></header><Nav/><main id="main" tabIndex={-1} className="main">
    <IntelligenceNav />
    {layers&&<LayerPlanning/>}
    {broilers&&<>
    {layers&&<h2 className="planning-kind-title">Broiler flocks</h2>}
    <section className="ops-note planning-intro" id="lifecycle"><h2>Flock lifecycle</h2><p>Enter a hatch date when known. Purchase date can be used as a temporary lifecycle anchor, but the app labels it as an estimate. Six weeks is a planning target, not an automatic slaughter command.</p></section>
    <LoadState status={status} error={error} what="flock plans" onRetry={()=>void load()}/>
    <section className="section ops-note" id="forecasts"><h2>Actual and forecast</h2><p>Day, week and observed daily gain come from recorded dates and weighings. Columns marked <span className="ds-chip plain">Forecast</span> are projections from those records: they are planning targets, never a record of what happened, and an actual slaughter record always replaces them.</p></section>
    {status!=="ready"?null:rows.length===0?<section className="section ds-empty">No broiler flocks yet. Start a broiler flock on the Flocks page.</section>:<section className="section card"><div className="ds-table-wrap"><table className="ds-table planning-table"><thead><tr><th scope="col">Flock</th><th scope="col">Approx. age target <span className="ds-chip plain">Forecast</span></th><th scope="col">Weight readiness</th><th scope="col">Weight target date <span className="ds-chip plain">Forecast</span></th><th scope="col">Harvest signal</th></tr></thead><tbody>{rows.map(x=><tr key={x.batch.id}>
      <th scope="row"><strong>{x.batch.name}</strong><span>{x.lifecycle.source.replaceAll("_"," ")} · Day {x.lifecycle.ageDays} · Week {x.lifecycle.ageWeeks}</span><span className="ds-chip plain">{x.batch.slaughterDecisionMode.replaceAll("_"," ")}</span></th>
      <td><strong>{formatDate(x.lifecycle.ageTargetDate)}</strong><span>{x.lifecycle.daysToAgeTarget===0?"Target reached":x.lifecycle.daysToAgeTarget+" days remaining"}</span></td>
      <td><strong>{x.lifecycle.weightReady?"Target reached":"Not reached"}</strong><span>{x.lifecycle.adgKgPerDay?(x.lifecycle.adgKgPerDay*1000).toFixed(0)+" g/day observed gain":"Add two live-weight records to project weight date"}</span></td>
      <td><strong>{x.lifecycle.projectedWeightDate?formatDate(x.lifecycle.projectedWeightDate):"Not enough data"}</strong><span>{x.batch.targetLiveWeightKg?"Target "+Number(x.batch.targetLiveWeightKg).toFixed(2)+" kg live":"No live-weight target configured"}</span></td>
      <td><strong>{x.lifecycle.recommendation.replaceAll("_"," ")}</strong><span>{x.lifecycle.isBeyondSixWeeks?"Beyond 6 weeks - review weight, feed cost and market demand":"Within normal 6-week planning window"}</span></td>
    </tr>)}</tbody></table></div></section>}
    <section className="section card" id="rules"><h2>Calculation rules</h2><div className="rule-list">
      <div><strong>1. Daily age</strong><span>Age is calculated from hatch date. If hatch date is unavailable, purchase date is used and clearly marked as an estimate.</span></div>
      <div><strong>2. Age target</strong><span>The default is 42 days, configurable per batch. The date is approximate and never replaces an actual slaughter record.</span></div>
      <div><strong>3. Weight target</strong><span>If a farmer wants heavier birds, enter a live-weight target and record weights. The app uses observed average daily gain to estimate when that target may be reached.</span></div>
      <div><strong>4. Decision</strong><span>AGE, WEIGHT, AGE OR WEIGHT, and MANUAL modes let the farmer decide how to harvest. Carrying birds beyond six weeks remains fully supported.</span></div>
    </div></section>
    </>}
  </main></div>
}