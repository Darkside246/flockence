"use client";
import { formatDate } from "@/lib/ds-format.mjs";
import { tabListKeys } from "@/lib/tab-keys.mjs";
import { useSubmitOnce } from "@/components/use-submit-once";
import { useEffect,useState } from "react";
import { RowMenu, SortHeader, useTableSort } from "@/components/ds";
import { Nav } from "@/components/nav";
import { PageActions } from "@/components/page-actions";
import { LoadState } from "@/components/page-states";
import { loadList } from "@/lib/page-load.mjs";
import { TypeToConfirm } from "@/components/type-to-confirm";
import { FlockEditDialog } from "@/components/flock-edit-dialog";
import { useSession } from "@/components/auth-gate";
import { confirmBox } from "@/components/ask-dialog";
import { flockLocation } from "@/lib/occupancy.mjs";
import { FlockDetail } from "@/components/flock-detail";

type Batch={houses?:{name:string;birds:number}[]|null;placementHouse?:string|null;id:string;name:string;startDate:string;liveBirdCount?:number|null;liveBirdCountError?:string|null;reservedBirds?:number;availableBirds?:number;productionType?:string|null;layerStage?:string|null;species?:string;breed?:string|null;placementNotes?:string|null;strain?:string|null;sex?:string|null;hatchery?:string|null;sourceLot?:string|null;placementQuality?:string|null;hatchDate?:string|null;purchaseDate?:string|null;expectedSlaughter?:string|null;targetSlaughterAgeDays:number;slaughterDecisionMode:string;targetLiveWeightKg?:number|null;status:string;initialChicks:number;chickCostMinor:number;mortalityEvents:{quantity:number}[];birdCounts?:{liveCount:number}[]};

async function readJson(r:Response){const t=await r.text();if(!r.ok)throw new Error(t||"Request failed.");return t?JSON.parse(t):null}

export default function Batches(){
  const { busy: formBusy, once: submitOnce } = useSubmitOnce();
 const [batches,setBatches]=useState<Batch[]>([]); const [error,setError]=useState("");
 const isOwner=useSession()?.role==="OWNER";
 const [houses,setHouses]=useState<string[]>([]);
 useEffect(()=>{fetch("/api/settings").then(r=>r.ok?r.json():null).then(d=>{const breed=(d?.settings??[]).find((x:{key:string})=>x.key==="default_breed")?.value;if(breed)setForm(f=>f.breed?f:{...f,breed})}).catch(()=>{})},[]);
 useEffect(()=>{fetch("/api/pens").then(r=>r.ok?r.json():[]).then(rows=>Array.isArray(rows)&&setHouses(rows.filter((p:{active?:boolean})=>p.active!==false).map((p:{name:string})=>p.name))).catch(()=>{})},[]);
 const [form,setForm]=useState({name:"",productionType:"BROILER",layerStage:"CHICK",species:"CHICKEN",breed:"",strain:"",sex:"MIXED",hatchery:"",sourceLot:"",placementQuality:"GOOD",placementNotes:"",placementHouse:"",arrival:"hatched",hatchDate:"",purchaseDate:"",ageAtPurchaseWeeks:"",initialChicks:"",chickCost:"290",dealer:"",newDealer:"",targetAge:"42",mode:"AGE_OR_WEIGHT",targetWeight:""});
 // Chick prices (owner, 2026-11-02): the usual price, or the price last paid to the chosen dealer; always editable.
 type ChickPrices={defaultPriceMinor:number;dealers:{id:string;name:string;lastPriceMinor:number|null;lastBought:string|null}[]};
 const [prices,setPrices]=useState<ChickPrices>({defaultPriceMinor:290,dealers:[]});
 const [priceTouched,setPriceTouched]=useState(false);
 const loadPrices=async()=>{try{const r=await fetch("/api/chick-prices",{cache:"no-store"});if(!r.ok)return;const d=await r.json() as ChickPrices;setPrices(d);setForm(f=>f.dealer===""&&!priceTouched?{...f,chickCost:String(d.defaultPriceMinor)}:f)}catch{/* the form keeps its own default */}};
 const chooseDealer=(dealer:string)=>{const known=prices.dealers.find(d=>d.id===dealer);setPriceTouched(false);setForm(f=>({...f,dealer,newDealer:dealer==="__new"?f.newDealer:"",chickCost:String(known?.lastPriceMinor??prices.defaultPriceMinor)}))};
 const saveUsualPrice=async()=>{try{const r=await fetch("/api/chick-prices",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({defaultPriceMinor:Number(form.chickCost)})});const d=await readJson(r);setPrices(p=>({...p,defaultPriceMinor:d.defaultPriceMinor}));setError("")}catch(e){setError(e instanceof Error?e.message:"Unable to save the usual price.")}};
 // Active and past flocks are two lists (directive §42); a closed or harvested flock keeps all its history.
 const isPast=(b:Batch)=>["CLOSED","SLAUGHTERED"].includes(b.status);
 const [view,setView]=useState<"active"|"past">("active");
 const activeCount=batches.filter(b=>!isPast(b)).length,pastCount=batches.length-activeCount;
 const filteredBatches=batches.filter(b=>view==="past"?isPast(b):!isPast(b));
 const liveOf=(b:Batch)=>b.liveBirdCount===undefined?Math.max(0,b.initialChicks-b.mortalityEvents.reduce((s,m)=>s+m.quantity,0)):b.liveBirdCount;
 const productionOf=(b:Batch)=>b.productionType||(b.species==="LAYER"?"LAYER":"BROILER");
 const ageStart=(b:Batch)=>new Date(b.hatchDate||b.purchaseDate||b.startDate);
 const flockSort=useTableSort(filteredBatches,{name:b=>b.name,live:b=>liveOf(b),age:b=>-ageStart(b).getTime(),harvest:b=>productionOf(b)==="LAYER"||!b.expectedSlaughter?null:new Date(b.expectedSlaughter),target:b=>productionOf(b)==="LAYER"||!b.targetLiveWeightKg?null:Number(b.targetLiveWeightKg)});
 const visibleBatches=flockSort.rows;
 const [viewing,setViewing]=useState<Batch|null>(null);
 const recordMortalityFor=(id:string)=>{setViewing(null);setMort(m=>({...m,batchId:id}));requestAnimationFrame(()=>document.getElementById("record-mortality")?.scrollIntoView({behavior:"smooth",block:"start"}))};
 async function closeBatch(batch: Batch) {
   if (!(await confirmBox({ title: `Close ${batch.name}?`, detail: "The flock leaves the active list. All its farm history is kept.", confirm: "Close flock" }))) return;
   try {
     const r=await fetch("/api/batches?id="+encodeURIComponent(batch.id),{method:"PATCH"});
     if (!r.ok) throw new Error((await r.json()).error || "Unable to close flock.");
     await load();
   } catch(e){setError(e instanceof Error ? e.message : "Unable to close flock.");}
 }
 const [canDelete,setCanDelete] = useState(false);
 const [canEdit,setCanEdit] = useState(false);
 const [deleting,setDeleting] = useState<Batch|null>(null);
 const [editing,setEditing] = useState<Batch|null>(null);
 useEffect(() => {
   fetch("/api/auth/me").then(r => r.ok ? r.json() : null).then(d => { setCanDelete(d?.user?.role === "OWNER"); setCanEdit(d?.user?.role === "OWNER" || d?.user?.role === "MANAGER"); }).catch(() => {});
 }, []);
 async function removeBatch(batch: Batch) {
   const response = await fetch("/api/batches?id=" + encodeURIComponent(batch.id) + "&confirm=DELETE", {method:"DELETE"});
   const result = await response.json().catch(() => ({}));
   if (!response.ok) throw new Error(result.error || "Could not delete flock.");
   setDeleting(null);
   await load();
 }
 const [mort,setMort]=useState({batchId:"",date:new Date().toISOString().slice(0,10),quantity:"",reason:""});
 const [listError,setListError]=useState<string|null>(null),[listLoaded,setListLoaded]=useState(false);
 // §50: the flock list says "loading" or what failed, never "No active flocks" when the list did not arrive. A refresh
 // after an action that fails keeps the list and shows the message above it.
 const load=async()=>{try{setBatches(await loadList<Batch>("/api/batches","flocks"));setListLoaded(true);setListError(null)}catch(e){const why=e instanceof Error?e.message:"Your flocks could not be loaded.";if(listLoaded)setError(why);else setListError(why)}};
 const listStatus=listLoaded?"ready" as const:listError?"failed" as const:"loading" as const;
 useEffect(()=>{void load();void loadPrices()},[]);
 const create=async(e:React.FormEvent)=>{e.preventDefault();try{const r=await fetch("/api/batches",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:form.name,productionType:form.productionType,layerStage:form.layerStage,species:form.species,breed:form.breed||null,strain:form.strain||null,sex:form.sex||null,hatchery:form.hatchery||null,sourceLot:form.sourceLot||null,placementQuality:form.placementQuality||null,placementNotes:form.placementNotes||null,placementHouse:form.placementHouse||null,startDate:(form.arrival==="hatched"?form.hatchDate:form.purchaseDate)||new Date().toISOString().slice(0,10),hatchDate:form.arrival==="hatched"?form.hatchDate||null:null,purchaseDate:form.arrival==="bought"?form.purchaseDate||null:null,ageAtPurchaseWeeks:form.arrival==="bought"&&form.ageAtPurchaseWeeks!==""?Number(form.ageAtPurchaseWeeks):null,initialChicks:Number(form.initialChicks),chickCostMinor:Number(form.chickCost),...(form.dealer==="__new"&&form.newDealer.trim()?{newDealerName:form.newDealer.trim()}:form.dealer&&form.dealer!=="__new"?{supplierId:form.dealer}:{}),targetSlaughterAgeDays:Number(form.targetAge),slaughterDecisionMode:form.mode,targetLiveWeightKg:form.targetWeight?Number(form.targetWeight):null})});await readJson(r);setForm({...form,name:"",initialChicks:""});void loadPrices();await load()}catch(e){setError(e instanceof Error?e.message:"Unable to create batch.")}};
 const mortality=async(e:React.FormEvent)=>{e.preventDefault();try{const r=await fetch("/api/mortality",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...mort,quantity:Number(mort.quantity)})});await readJson(r);setMort({...mort,quantity:""});await load()}catch(e){setError(e instanceof Error?e.message:"Unable to record mortality.")}};
 return <div className="shell"><header className="topbar"><div className="brand"><div><h1>Flocks</h1><p>Set up broiler meat flocks and layer egg flocks in one place.</p></div><PageActions path="/batches" /></div></header><Nav/><main id="main" tabIndex={-1} className="main">
 {error&&<div className="card empty" role="alert">Error: {error}</div>}
 <div className="ds-split flocks-layout"><div className="ds-stack"><section className="card flocks-list" aria-labelledby="flock-list-title"><div className="section-head"><div><h2 id="flock-list-title">{view==="past"?"Past flocks":"Active flocks"}</h2><p>{visibleBatches.length} flock{visibleBatches.length===1?"":"s"}{view==="past"?" closed or harvested; their history is kept":" on the farm now"}. Open a flock for its details.</p></div></div><div className="ds-tabs" role="tablist" aria-label="Flock lists" onKeyDown={tabListKeys}><button type="button" role="tab" className="ds-tab" aria-selected={view==="active"} onClick={()=>setView("active")}>Active ({activeCount})</button><button type="button" role="tab" className="ds-tab" aria-selected={view==="past"} onClick={()=>setView("past")}>Past ({pastCount})</button></div>{listStatus!=="ready"?<LoadState status={listStatus} error={listError} what="flocks" onRetry={()=>{setListError(null);void load()}}/>:visibleBatches.length===0?<div className="ds-empty" role="status">{view==="past"?"No closed or harvested flocks yet.":"No active flocks. Start a new flock below."}</div>:<div className="ds-table-wrap"><table className="ds-table flocks-table"><thead><tr><SortHeader sorting={flockSort} column="name">Flock</SortHeader><SortHeader sorting={flockSort} column="live" numeric>Live birds</SortHeader><SortHeader sorting={flockSort} column="age" first="desc">Age</SortHeader><SortHeader sorting={flockSort} column="harvest" first="asc">Harvest</SortHeader><SortHeader sorting={flockSort} column="target" first="desc">Target weight</SortHeader>{(canEdit||canDelete) && <th scope="col"><span className="visually-hidden">Actions</span></th>}</tr></thead><tbody>{visibleBatches.map(b=>{const live=liveOf(b);const production=productionOf(b);return <tr key={b.id}><th scope="row"><button type="button" className="flock-open" onClick={()=>setViewing(b)} aria-haspopup="dialog"><strong>{b.name}</strong></button>{b.placementNotes && <span>{b.placementNotes}</span>}<span>{production==="LAYER"?"Layer flock":"Broiler flock"}{production==="LAYER"&&b.layerStage?" · "+b.layerStage.replaceAll("_"," ").toLowerCase():""} · {b.hatchDate?formatDate(b.hatchDate):"Hatch date unknown"} · {b.status}</span><span className="flock-location">{flockLocation({...b,liveBirdCount:b.liveBirdCount??null})??"House not set"}</span></th><td className="num">{live==null?<><strong title={b.liveBirdCountError??undefined}>Check records</strong><span>{b.liveBirdCountError??"The records do not add up"}</span></>:<><strong>{live}</strong><span>live birds</span></>}{(b.reservedBirds??0)>0 && <span className="flock-reserved" title="Birds promised on open live-bird orders. They stay in the flock until collected or delivered.">{b.reservedBirds} reserved · {b.availableBirds} free to sell</span>}</td><td><strong>Day {Math.max(0,Math.floor((Date.now()-ageStart(b).getTime())/86400000))}</strong><span>flock age</span></td><td><strong>{production==="LAYER"?"Egg production":b.expectedSlaughter?formatDate(b.expectedSlaughter):"Not set"}</strong><span>{production==="LAYER"?"No broiler harvest target":"approx. harvest date"}</span></td><td><strong>{production==="LAYER"?"Not applicable":b.targetLiveWeightKg?Number(b.targetLiveWeightKg).toFixed(2)+" kg":"Not set"}</strong><span>{production==="LAYER"?"Layer production":"target live weight"}</span></td>{(canEdit||canDelete) && <td className="flocks-actions"><div className="row-actions">{canEdit && b.status==="ACTIVE" && <button type="button" className="button" onClick={()=>setEditing(b)}>Edit flock</button>}<RowMenu label={b.name} items={[canDelete && production==="BROILER" && live===0 && b.status==="ACTIVE" && {label:"Close flock",onSelect:()=>void closeBatch(b)},canDelete && {label:"Delete flock",danger:true,onSelect:()=>setDeleting(b)}]}/></div></td>}</tr>})}</tbody></table></div>}</section><section className="card" id="record-mortality"><div className="section-head"><div><h2>Record mortality</h2></div></div><form className="form flocks-mortality" onSubmit={submitOnce(mortality)}><label>Batch<select value={mort.batchId} onChange={e=>setMort({...mort,batchId:e.target.value})} required><option value="">Select batch</option>{batches.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label><label>Date<input type="date" value={mort.date} onChange={e=>setMort({...mort,date:e.target.value})}/></label><label>Birds died<input type="number" min="1" value={mort.quantity} onChange={e=>setMort({...mort,quantity:e.target.value})} required/></label><label>Reason<input value={mort.reason} onChange={e=>setMort({...mort,reason:e.target.value})} placeholder="Optional"/></label><button className="button button-primary" disabled={formBusy}>{formBusy ? "Saving…" : "Record mortality"}</button></form></section></div><section className="card flocks-new" id="new" aria-labelledby="new-flock-title"><div className="section-head"><div><h2 id="new-flock-title">Start a new flock</h2><p className="muted">Start with the four things you need in the yard. Advanced supplier, placement and production settings can be added without slowing down flock creation.</p></div><span className="badge">FAST SETUP</span></div><form className="form" onSubmit={submitOnce(create)}>
  <div className="grid2">
    <label>Flock name<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="September Batch A" required/></label>
    <label>Production system<select value={form.productionType} onChange={e=>setForm({...form,productionType:e.target.value})}><option value="BROILER">Broiler - meat production</option><option value="LAYER">Layer - table egg production</option></select></label>
    <label>Initial birds placed<input type="number" min="1" value={form.initialChicks} onChange={e=>setForm({...form,initialChicks:e.target.value})} placeholder="e.g. 120" required/></label>
    {/* Owner, 4 Dec 2026: birds are not always day-old chicks. Bought older (started pullets, point of lay), the age then
        gives an estimated hatch date, so stage, end of lay and harvest targets are right (lib/flock-age.mjs). */}
    <fieldset className="flock-arrival" style={{gridColumn:"1 / -1"}}><legend>How did these birds arrive?</legend>
      <div className="flock-arrival-choices">
        <label className="flock-arrival-choice"><input type="radio" name="arrival" checked={form.arrival==="hatched"} onChange={()=>setForm({...form,arrival:"hatched"})}/>Hatched here, or day-old chicks with a known hatch date</label>
        <label className="flock-arrival-choice"><input type="radio" name="arrival" checked={form.arrival==="bought"} onChange={()=>setForm({...form,arrival:"bought"})}/>Bought older: started pullets or point-of-lay birds</label>
      </div>
      {form.arrival==="hatched"
        ? <div className="grid2"><label>Hatch date<input type="date" value={form.hatchDate} onChange={e=>setForm({...form,hatchDate:e.target.value})}/></label></div>
        : <div className="grid2">
            <label>Date bought<input type="date" required value={form.purchaseDate} onChange={e=>setForm({...form,purchaseDate:e.target.value})}/></label>
            <label>Age when bought (weeks)<input type="number" min="0" max="150" step="1" inputMode="numeric" value={form.ageAtPurchaseWeeks} onChange={e=>setForm({...form,ageAtPurchaseWeeks:e.target.value})} placeholder="e.g. 13"/><small className="password-rule">0 for day-old chicks, about 13 for started pullets, 18 to 20 for point of lay. The hatch date is worked out and shown as an estimate.</small></label>
          </div>}
    </fieldset>
    <label>Chick dealer<select value={form.dealer} onChange={e=>chooseDealer(e.target.value)}><option value="">Usual dealer (BBD {(prices.defaultPriceMinor/100).toFixed(2)})</option>{prices.dealers.map(d=><option key={d.id} value={d.id}>{d.name}{d.lastPriceMinor!=null?` (last BBD ${(d.lastPriceMinor/100).toFixed(2)})`:""}</option>)}<option value="__new">+ A different dealer…</option></select></label>
    {form.dealer==="__new"&&<label>Dealer name<input value={form.newDealer} maxLength={80} onChange={e=>setForm({...form,newDealer:e.target.value})} placeholder="e.g. the dealer's name" required/></label>}
    <label>Price per chick BBD<input type="number" step="0.01" min="0" value={Number(form.chickCost)/100} onChange={e=>{setPriceTouched(true);setForm({...form,chickCost:String(Math.round(Number(e.target.value)*100))})}}/>
      {isOwner&&form.dealer===""&&Number(form.chickCost)!==prices.defaultPriceMinor&&<button type="button" className="button" style={{marginTop:6}} onClick={()=>void saveUsualPrice()}>Make BBD {(Number(form.chickCost)/100).toFixed(2)} my usual price</button>}</label>
  </div>
  {form.productionType==="LAYER" && <div className="flocks-sub"><div className="section-head"><div><h3>Current layer stage</h3><p>Choose where this flock is today so egg collection and stage history are correct.</p></div><span className="badge">REQUIRED FOR EGGS</span></div><label>Stage<select value={form.layerStage} onChange={e=>setForm({...form,layerStage:e.target.value})}><option value="CHICK">Chick</option><option value="GROWER">Grower</option><option value="PULLET">Pullet</option><option value="PRE_LAY">Pre-lay</option><option value="LAYING">Laying</option><option value="MOLT">Molt</option><option value="SPENT">Spent</option></select></label></div>}
  {form.productionType==="BROILER" && <div className="flocks-sub"><div className="section-head"><div><h3>Broiler harvest target</h3><p>These are planning settings, not an automatic harvest instruction.</p></div><span className="badge">OPTIONAL</span></div><div className="grid2"><label>Target harvest age (days)<input type="number" min="1" value={form.targetAge} onChange={e=>setForm({...form,targetAge:e.target.value})}/></label><label>Harvest decision<select value={form.mode} onChange={e=>setForm({...form,mode:e.target.value})}><option value="AGE_OR_WEIGHT">Age or weight</option><option value="AGE_TARGET">Age target</option><option value="WEIGHT_TARGET">Weight target</option><option value="MANUAL">Manual review</option></select></label><label>Target live weight kg<input type="number" min="0" step="0.01" value={form.targetWeight} onChange={e=>setForm({...form,targetWeight:e.target.value})} placeholder="Optional"/></label></div></div>}
  <details className="flocks-sub flocks-advanced">
    <summary>Advanced flock setup</summary>
    <div className="form">
      <div className="grid2">
        <label>Species<select value={form.species} onChange={e=>setForm({...form,species:e.target.value})}><option value="CHICKEN">Chicken</option><option value="DUCK">Duck</option><option value="TURKEY">Turkey</option><option value="OTHER_POULTRY">Other poultry</option></select></label>
        <label>Sex<select value={form.sex} onChange={e=>setForm({...form,sex:e.target.value})}><option>MIXED</option><option>MALE</option><option>FEMALE</option></select></label>
        <label>Breed<input value={form.breed} onChange={e=>setForm({...form,breed:e.target.value})} placeholder="Optional"/></label>
        <label>Strain / line<input value={form.strain} onChange={e=>setForm({...form,strain:e.target.value})} placeholder="Optional"/></label>
        <label>Hatchery / source<input value={form.hatchery} onChange={e=>setForm({...form,hatchery:e.target.value})} placeholder="Optional"/></label>
        <label>Source lot<input value={form.sourceLot} onChange={e=>setForm({...form,sourceLot:e.target.value})} placeholder="Optional supplier lot"/></label>
        <label>Placement quality<select value={form.placementQuality} onChange={e=>setForm({...form,placementQuality:e.target.value})}><option>GOOD</option><option>ACCEPTABLE</option><option>POOR</option><option>UNKNOWN</option></select></label>
        <label>Placed in house<select value={form.placementHouse} onChange={e=>setForm({...form,placementHouse:e.target.value})}><option value="">Not set</option>{houses.map(h=><option key={h}>{h}</option>)}</select></label>
        <label style={{gridColumn:"1 / -1"}}>Placement notes<input value={form.placementNotes} onChange={e=>setForm({...form,placementNotes:e.target.value})}/></label>
      </div>
    </div>
  </details>
  <button className="button button-primary flocks-submit" disabled={formBusy}>{formBusy ? "Saving…" : "Start flock"}</button>
 </form></section></div>
 <TypeToConfirm open={deleting!==null} title={"Delete "+(deleting?.name??"flock")+"?"} actionLabel="Delete flock" onClose={()=>setDeleting(null)} onConfirm={async()=>{if(deleting)await removeBatch(deleting)}}><p>This removes the flock and its daily checks, deaths, weights, feed use and bird counts. It cannot be undone.</p><p>A flock with slaughter, stock, sales, treatment or egg records cannot be deleted because those trace food back to it. Close it instead and its history stays.</p></TypeToConfirm>
 <FlockDetail flock={viewing} canEdit={canEdit} onClose={()=>setViewing(null)} onEdit={id=>{const b=batches.find(x=>x.id===id);setViewing(null);if(b)setEditing(b)}} onRecordMortality={recordMortalityFor}/>
 <FlockEditDialog flock={editing} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);void load()}}/>
 </main></div>
}