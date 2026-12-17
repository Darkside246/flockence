"use client";
import { Unit } from "@/components/ds";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Nav } from "@/components/nav";
import { useSession } from "@/components/auth-gate";
import { SettingsBackLink } from "@/components/page-states";
import { barbadosParishes, housingLabels, setupLayerStages, roleLabels, purposeLabels, speciesLabels, waterLabels, treatmentLabels, powerLabels, vetLabels, buyerLabels, type FarmSetup, type SetupPen, type SetupFlock, type SetupAnimal } from "@/lib/farm-setup";
import { stepsFor, operationFor, keepsPoultry, animalsFromOperation } from "@/lib/onboarding-steps.mjs";
import "./setup.css";

const initial: FarmSetup = { name: "", operation: "", country: "Barbados", parish: "", community: "", unit: "ft", pens: [], flocks: [],
  role: "", purpose: "", animals: [], water: { sources: [], tankLitres: null, treatment: "" }, power: { sources: [], backup: "" }, services: { vet: "", buyers: [] } };
type Labels = Record<string, string>;

/** Tap-to-choose cards: one answer (radio) or several (checkbox). */
function Choices({ legend, labels, value, onChange, multiple = false, columns }: { legend: string; labels: Labels; value: string | string[]; onChange: (next: string | string[]) => void; multiple?: boolean; columns: 2 | 3 | 4 }) {
  const chosen = (code: string) => multiple ? (value as string[]).includes(code) : value === code;
  return <fieldset className="setup-choices" data-columns={columns}><legend>{legend}</legend>
    {Object.entries(labels).map(([code, label]) => <label key={code} className="setup-choice">
      <input type={multiple ? "checkbox" : "radio"} name={legend} checked={chosen(code)}
        onChange={() => onChange(multiple ? (chosen(code) ? (value as string[]).filter((c) => c !== code) : [...(value as string[]), code]) : code)} />{label}</label>)}
  </fieldset>;
}

export default function FarmSetupPage() {
  const session = useSession();
  const [profile, setProfile] = useState(initial);
  const [existingPens, setExistingPens] = useState<{ id: string; name: string }[]>([]);
  const availablePens = [...existingPens, ...profile.pens.filter((pen) => !existingPens.some(({ id }) => id === pen.id))];
  const [step, setStep] = useState(0);
  const steps = stepsFor(profile.animals);
  const current = steps[Math.min(step, steps.length - 1)];
  const last = steps.length - 1;
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const request = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/farm-setup", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        const loaded: FarmSetup = { ...initial, ...(data.draft ?? data.profile) };
        if (!loaded.animals.length) loaded.animals = animalsFromOperation(loaded.operation);
        setProfile(loaded);
        setExistingPens(data.existingPens ?? []);
      })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => { if (step > 0 || finished) heading.current?.focus(); }, [step, finished]);

  function setAnimals(animals: SetupAnimal[]) {
    // The poultry type follows the animals; without poultry the poultry pages and their entries go.
    setProfile((p) => ({ ...p, animals, operation: operationFor(animals),
      ...(keepsPoultry(animals) ? {} : { pens: [], flocks: [] }) }));
    setMessage("");
  }

  function change<K extends keyof FarmSetup>(key: K, value: FarmSetup[K]) {
    setProfile((current) => ({ ...current, [key]: value }));
    setMessage("");
  }

  async function save(mode: "draft" | "finish", advance = false) {
    if (request.current) return;
    request.current = true;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/farm-setup", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, profile }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? "Could not save your setup. Please try again.");
      if (mode === "finish") setFinished(true);
      else if (advance) setStep((value) => value + 1);
      else setMessage("Progress saved. You can return from Settings.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save your setup.");
    } finally {
      request.current = false;
      setSaving(false);
    }
  }

  function updatePen(id: string, values: Partial<SetupPen>) {
    setProfile((current) => ({ ...current, pens: current.pens.map((pen) => pen.id === id ? { ...pen, ...values } : pen) }));
  }

  function addPen(copy?: SetupPen) {
    const id = crypto.randomUUID();
    setProfile((current) => ({ ...current, pens: [...current.pens, copy
      ? { ...copy, id, name: "", occupants: null, status: "EMPTY" }
      : { id, name: "", length: 0, width: 0, unit: current.unit, housingMode: "OPEN_SIDED_HOT", status: "EMPTY", capacity: null, occupants: null, notes: "" }] }));
  }

  function addFlock() {
    const id = crypto.randomUUID();
    setProfile((current) => ({
      ...current,
      flocks: [...current.flocks, {
        id, name: "", birds: 0, productionType: current.animals.some((a) => a.species === "CHICKEN_EGGS") && !current.animals.some((a) => a.species === "CHICKEN_MEAT" || a.species === "DUCKS" || a.species === "TURKEYS") ? "LAYER" : "BROILER",
        layerStage: null, breed: "", approximateAgeWeeks: null, placementDate: "", penId: "",
      }],
    }));
  }

  function updateFlock(id: string, fields: Partial<SetupFlock>) {
    setProfile((current) => ({ ...current, flocks: current.flocks.map((flock) => flock.id === id ? { ...flock, ...fields } : flock) }));
  }

  function next(event: FormEvent) {
    event.preventDefault();
    if (current.id === "farm" && profile.name.trim().length < 2) { setError("Enter your farm's name."); return; }
    if (current.id === "animals" && !profile.animals.length) { setError("Choose at least one kind of animal."); return; }
    void save(step === last ? "finish" : "draft", step < last);
  }

  const owner = session?.role === "OWNER";

  return <div className="shell">
    <header className="topbar"><div className="brand"><div><h1>Set up your farm</h1><p>A few short pages. Skip anything you are not sure of and come back later.</p></div></div></header>
    <Nav />
    <main id="main" tabIndex={-1} className="main farm-setup">
      <SettingsBackLink path="/farm-setup" />
      {loading ? <section className="ds-card setup-panel" aria-busy="true"><div className="ds-card-body ds-stack"><p role="status">Loading farm profile…</p><span className="ds-skeleton" /><span className="ds-skeleton" /></div></section>
        : loadError ? <section className="ds-card setup-panel"><div className="ds-card-body">
          <div className={owner ? "ds-error" : "ds-empty"}><strong role="alert">{owner ? "We couldn’t load your farm profile." : "Only the farm owner can set up or change the farm profile."}</strong>
            <div className="ds-actions"><button type="button" className="button" onClick={() => { setLoadError(false); setLoading(true); setRetry(retry + 1); }}>Try again</button></div></div>
        </div></section>
        : finished ? <section className="ds-card setup-panel"><div className="ds-card-body"><h2 ref={heading} tabIndex={-1}>Your farm profile is saved</h2><p>Flockence now shows the screens for the animals you keep. You can change any answer later in Settings › Farm setup.</p><div className="ds-actions"><Link href="/" className="button button-primary">Go to dashboard</Link><Link href="/housing" className="button">Manage houses &amp; pens</Link><Link href="/batches" className="button">Manage flocks</Link></div></div></section>
        : <form className="ds-card setup-panel" onSubmit={next}>
          <div className="ds-card-head setup-progress">
            <p className="setup-progress-count"><strong>Step {step + 1} of {steps.length}</strong><span>{current.label}</span></p>
            <progress className="setup-progress-bar" max={steps.length} value={step + 1} aria-label={`Step ${step + 1} of ${steps.length}`} />
            <ol className="setup-stages" aria-label="Setup steps">{steps.map((s, index) => <li key={s.id} aria-current={index === step ? "step" : undefined} data-done={index < step || undefined}>
              {index < step ? <button type="button" className="setup-stage-link" disabled={saving} onClick={() => { setStep(index); setError(""); }}><span className="setup-stage-number" aria-hidden="true">{index + 1}</span>{s.label}</button>
                : <><span className="setup-stage-number" aria-hidden="true">{index + 1}</span>{s.label}</>}</li>)}</ol>
          </div>
          <div className="ds-card-body">
          <h2 ref={heading} tabIndex={-1}>{current.title}</h2>
          <fieldset disabled={saving}>
            {current.id === "farm" && <>
              <label className="ds-field">Farm name<input required maxLength={120} value={profile.name} onChange={(event) => change("name", event.target.value)} /></label>
              <Choices legend="You are the farm's" labels={roleLabels} columns={4} value={profile.role} onChange={(v) => change("role", v as FarmSetup["role"])} />
              <Choices legend="You farm as" labels={purposeLabels} columns={4} value={profile.purpose} onChange={(v) => change("purpose", v as FarmSetup["purpose"])} />
              <label className="ds-field">Preferred measurements<select value={profile.unit} onChange={(event) => change("unit", event.target.value as FarmSetup["unit"])}><option value="ft">Feet</option><option value="m">Metres</option></select></label>
            </>}
            {current.id === "animals" && <>
              <Choices legend="Tap every kind you keep" labels={speciesLabels} columns={4} multiple value={profile.animals.map((a) => a.species)}
                onChange={(codes) => setAnimals((codes as SetupAnimal["species"][]).map((species) => profile.animals.find((a) => a.species === species) ?? { species, count: null }))} />
              {profile.animals.length > 0 && <fieldset className="setup-counts"><legend>About how many? Leave blank if not sure.</legend>
                <div className="ds-form-grid">{profile.animals.map((animal) => <label key={animal.species} className="ds-field">{speciesLabels[animal.species]}
                  <input type="number" inputMode="numeric" min="0" max="1000000" value={animal.count ?? ""} onChange={(event) => setAnimals(profile.animals.map((a) => a.species === animal.species ? { ...a, count: event.target.value === "" ? null : Number(event.target.value) } : a))} /></label>)}</div>
              </fieldset>}
            </>}
            {current.id === "location" && <>
              <p>Location is optional. You can share just your country or parish, or leave it blank.</p>
              <label className="ds-field">Country<input maxLength={80} value={profile.country} onChange={(event) => setProfile({ ...profile, country: event.target.value, parish: "" })} /></label>
              {profile.country.trim().toLowerCase() === "barbados"
                ? <label className="ds-field">Parish (optional)<select value={profile.parish} onChange={(event) => change("parish", event.target.value)}><option value="">Select a parish</option>{barbadosParishes.map((parish) => <option key={parish}>{parish}</option>)}</select></label>
                : <label className="ds-field">Parish or region (optional)<input maxLength={80} value={profile.parish} onChange={(event) => change("parish", event.target.value)} /></label>}
              <label className="ds-field">District or community (optional)<input maxLength={120} value={profile.community} onChange={(event) => change("community", event.target.value)} /></label>
              <button type="button" className="button ds-btn-ghost" onClick={() => setProfile({ ...profile, country: "", parish: "", community: "" })}>Clear location</button>
            </>}
            {current.id === "housing" && <>
              <p>Add any pens you know about. You can leave this step empty and add pens later.</p>
              {profile.pens.map((pen, index) => <fieldset className="setup-pen" key={pen.id}>
                <legend>Pen {index + 1}</legend>
                <label className="ds-field">Pen name<input required maxLength={80} value={pen.name} onChange={(event) => updatePen(pen.id, { name: event.target.value })} /></label>
                <label className="ds-field">Housing type<select value={pen.housingMode} onChange={(event) => updatePen(pen.id, { housingMode: event.target.value as SetupPen["housingMode"] })}>{Object.entries(housingLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
                <div className="ds-form-grid">
                  <label className="ds-field">Length<Unit unit={pen.unit === "m" ? "m" : "ft"}><input required type="number" min="0.01" max="10000" step="any" value={pen.length || ""} onChange={(event) => updatePen(pen.id, { length: Number(event.target.value) })} /></Unit></label>
                  <label className="ds-field">Width<Unit unit={pen.unit === "m" ? "m" : "ft"}><input required type="number" min="0.01" max="10000" step="any" value={pen.width || ""} onChange={(event) => updatePen(pen.id, { width: Number(event.target.value) })} /></Unit></label>
                  <label className="ds-field">Units<select value={pen.unit} onChange={(event) => updatePen(pen.id, { unit: event.target.value as SetupPen["unit"] })}><option value="ft">Feet</option><option value="m">Metres</option></select></label>
                </div>
                <output className="setup-area">Floor area: {(pen.length * pen.width).toLocaleString(undefined, { maximumFractionDigits: 2 })} {pen.unit === "ft" ? "sq ft" : "m²"}</output>
                <div className="ds-form-grid">
                  <label className="ds-field">Status<select value={pen.status} onChange={(event) => updatePen(pen.id, { status: event.target.value as SetupPen["status"] })}><option value="ACTIVE">Active</option><option value="EMPTY">Empty</option><option value="MAINTENANCE">Under maintenance</option><option value="INACTIVE">Inactive</option></select></label>
                  <label className="ds-field">Estimated capacity (optional)<input type="number" min="0" max="1000000" value={pen.capacity ?? ""} onChange={(event) => updatePen(pen.id, { capacity: event.target.value === "" ? null : Number(event.target.value) })} /></label>
                  <label className="ds-field">Current birds (optional)<input type="number" min="0" max="1000000" value={pen.occupants ?? ""} onChange={(event) => updatePen(pen.id, { occupants: event.target.value === "" ? null : Number(event.target.value) })} /></label>
                </div>
                <p className="ds-field-hint">Floor area is a measurement. Enter your own capacity estimate. Bird numbers here describe occupancy only.</p>
                <label className="ds-field">Notes (optional)<textarea maxLength={500} value={pen.notes} onChange={(event) => updatePen(pen.id, { notes: event.target.value })} /></label>
                <div className="ds-actions"><button type="button" className="button" disabled={profile.pens.length >= 30} onClick={() => addPen(pen)}>Duplicate pen</button><button type="button" className="button ds-btn-ghost" onClick={() => setProfile((current) => ({ ...current, pens: current.pens.filter((item) => item.id !== pen.id), flocks: current.flocks.map((flock) => flock.penId === pen.id ? { ...flock, penId: "" } : flock) }))}>Remove pen</button></div>
              </fieldset>)}
              <button type="button" className="button" disabled={profile.pens.length >= 30} onClick={() => addPen()}>Add a pen</button>
            </>}
            {current.id === "flocks" && <>
              <p>Add one group for each flock. These starting counts will appear on your dashboard. You can skip this step if you have no birds yet.</p>
              {profile.flocks.map((flock, index) => <fieldset key={flock.id} className="setup-pen">
                <legend>Flock {index + 1}</legend>
                <label className="ds-field">Flock name<input required maxLength={80} value={flock.name} onChange={(event) => updateFlock(flock.id, { name: event.target.value })} /></label>
                <div className="ds-form-grid">
                  <label className="ds-field">Production type<select value={flock.productionType} onChange={(event) => updateFlock(flock.id, { productionType: event.target.value as SetupFlock["productionType"], layerStage: null })}>{profile.animals.some((a) => a.species === "CHICKEN_MEAT" || a.species === "DUCKS" || a.species === "TURKEYS") && <option value="BROILER">Meat birds</option>}{profile.animals.some((a) => a.species === "CHICKEN_EGGS") && <option value="LAYER">Layers</option>}</select></label>
                  <label className="ds-field">Starting live birds<input required type="number" min="1" max="1000000" value={flock.birds || ""} onChange={(event) => updateFlock(flock.id, { birds: Number(event.target.value) })} /></label>
                  <label className="ds-field">Initial pen (optional)<select value={flock.penId} onChange={(event) => updateFlock(flock.id, { penId: event.target.value })}><option value="">Unassigned</option>{availablePens.map((pen) => <option key={pen.id} value={pen.id}>{pen.name}</option>)}{flock.penId && !availablePens.some((pen) => pen.id === flock.penId) && <option value={flock.penId}>Pen no longer available</option>}</select></label>
                </div>
                {flock.productionType === "LAYER" && <label className="ds-field">Current laying stage<select required value={flock.layerStage ?? ""} onChange={(event) => updateFlock(flock.id, { layerStage: (event.target.value || null) as SetupFlock["layerStage"] })}><option value="">Choose a stage</option>{Object.entries(setupLayerStages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
                <div className="ds-form-grid">
                  <label className="ds-field">Breed (optional)<input maxLength={80} value={flock.breed} onChange={(event) => updateFlock(flock.id, { breed: event.target.value })} /></label>
                  <label className="ds-field">Approximate age in weeks (optional)<input type="number" min="0" max="520" value={flock.approximateAgeWeeks ?? ""} onChange={(event) => updateFlock(flock.id, { approximateAgeWeeks: event.target.value === "" ? null : Number(event.target.value) })} /></label>
                  <label className="ds-field">Placement date (optional)<input type="date" value={flock.placementDate} onChange={(event) => updateFlock(flock.id, { placementDate: event.target.value })} /></label>
                </div>
                <button type="button" className="button ds-btn-ghost" onClick={() => setProfile((current) => ({ ...current, flocks: current.flocks.filter((item) => item.id !== flock.id) }))}>Remove flock</button>
              </fieldset>)}
              <button type="button" className="button" disabled={profile.flocks.length >= 30} onClick={addFlock}>Add a flock</button>
            </>}
            {current.id === "water" && <>
              <Choices legend="Where does your water come from?" labels={waterLabels} columns={3} multiple value={profile.water.sources} onChange={(v) => change("water", { ...profile.water, sources: v as FarmSetup["water"]["sources"] })} />
              <div className="ds-form-grid">
                <label className="ds-field">Water storage (optional)<Unit unit="L"><input type="number" inputMode="numeric" min="0" max="10000000" value={profile.water.tankLitres ?? ""} onChange={(event) => change("water", { ...profile.water, tankLitres: event.target.value === "" ? null : Number(event.target.value) })} /></Unit></label>
                <label className="ds-field">Water treatment<select value={profile.water.treatment} onChange={(event) => change("water", { ...profile.water, treatment: event.target.value as FarmSetup["water"]["treatment"] })}><option value="">Choose</option>{Object.entries(treatmentLabels).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
              </div>
              <Choices legend="Power on the farm" labels={powerLabels} columns={4} multiple value={profile.power.sources} onChange={(v) => change("power", { ...profile.power, sources: v as FarmSetup["power"]["sources"] })} />
              <Choices legend="Backup power for fans and pumps?" labels={{ YES: "Yes", NO: "No" }} columns={2} value={profile.power.backup} onChange={(v) => change("power", { ...profile.power, backup: v as FarmSetup["power"]["backup"] })} />
            </>}
            {current.id === "services" && <>
              <Choices legend="Do you use a vet?" labels={vetLabels} columns={3} value={profile.services.vet} onChange={(v) => change("services", { ...profile.services, vet: v as FarmSetup["services"]["vet"] })} />
              <Choices legend="Who buys from you?" labels={buyerLabels} columns={3} multiple value={profile.services.buyers} onChange={(v) => change("services", { ...profile.services, buyers: v as FarmSetup["services"]["buyers"] })} />
              <p className="ds-field-hint">Only used for your own reports. Nothing here is shared unless you join a data programme, and then only as totals across many farms.</p>
            </>}
            {current.id === "review" && <dl className="ds-data setup-summary">
              <div><dt>Farm name</dt><dd>{profile.name}</dd></div>
              <div><dt>You</dt><dd>{[profile.role && roleLabels[profile.role], profile.purpose && purposeLabels[profile.purpose]].filter(Boolean).join(" · ") || "Not given"}</dd></div>
              <div><dt>Animals</dt><dd>{profile.animals.map((a) => speciesLabels[a.species] + (a.count != null ? " · " + a.count.toLocaleString() : "")).join("; ") || "None chosen"}</dd></div>
              <div><dt>Location</dt><dd>{[profile.community, profile.parish, profile.country].filter(Boolean).join(", ") || "Not shared"}</dd></div>
              {keepsPoultry(profile.animals) && <div><dt>Poultry pens to add</dt><dd>{profile.pens.length ? profile.pens.map((pen) => pen.name + " · " + pen.length + " × " + pen.width + " " + pen.unit).join("; ") : "None"}</dd></div>}
              {keepsPoultry(profile.animals) && <div><dt>Flocks to add</dt><dd>{profile.flocks.length ? profile.flocks.map((flock) => flock.name + " · " + flock.birds + " birds").join("; ") : "None"}</dd></div>}
              <div><dt>Water</dt><dd>{[profile.water.sources.map((c) => waterLabels[c]).join(", "), profile.water.tankLitres != null ? profile.water.tankLitres.toLocaleString() + " L stored" : "", profile.water.treatment && treatmentLabels[profile.water.treatment]].filter(Boolean).join(" · ") || "Not given"}</dd></div>
              <div><dt>Power</dt><dd>{[profile.power.sources.map((c) => powerLabels[c]).join(", "), profile.power.backup === "YES" ? "backup for fans and pumps" : profile.power.backup === "NO" ? "no backup" : ""].filter(Boolean).join(" · ") || "Not given"}</dd></div>
              <div><dt>Vet and buyers</dt><dd>{[profile.services.vet && vetLabels[profile.services.vet], profile.services.buyers.map((c) => buyerLabels[c]).join(", ")].filter(Boolean).join(" · ") || "Not given"}</dd></div>
              <div><dt>Measurements</dt><dd>{profile.unit === "ft" ? "Feet" : "Metres"}</dd></div>
            </dl>}
          </fieldset>
          {error && <p role="alert" className="ds-field-error setup-message">{error}</p>}
          {message && <p role="status" className="setup-message">{message}</p>}
          </div>
          <div className="ds-card-foot setup-foot">
            {step > 0 && <button type="button" className="button" disabled={saving} onClick={() => { setStep(step - 1); setError(""); }}>Back</button>}
            <button type="button" className="button ds-btn-ghost" disabled={saving} onClick={() => void save("draft")}>Save and continue later</button>
            <button type="submit" className="button button-primary" disabled={saving}>{saving ? "Saving…" : step === last ? "Finish setting up my farm" : "Next"}</button>
          </div>
        </form>}
    </main>
  </div>;
}
