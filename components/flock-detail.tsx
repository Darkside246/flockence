"use client";
import { useEffect, useRef } from "react";
import { flockLocation } from "@/lib/occupancy.mjs";

export type FlockDetailData = {
  id: string; name: string; status: string; productionType?: string | null; species?: string; layerStage?: string | null;
  startDate: string; hatchDate?: string | null; purchaseDate?: string | null; expectedSlaughter?: string | null;
  initialChicks: number; chickCostMinor?: number | null; liveBirdCount?: number | null; liveBirdCountError?: string | null;
  reservedBirds?: number; availableBirds?: number; houses?: { name: string; birds: number }[] | null; houseWarning?: string | null; placementHouse?: string | null;
  breed?: string | null; strain?: string | null; sex?: string | null; hatchery?: string | null; sourceLot?: string | null; placementQuality?: string | null; placementNotes?: string | null;
  targetSlaughterAgeDays?: number | null; slaughterDecisionMode?: string | null; targetLiveWeightKg?: number | string | null;
};

const NOT_RECORDED = "Not recorded";
const date = (v?: string | null) => {
  if (!v) return NOT_RECORDED;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? NOT_RECORDED : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};
const text = (v?: string | null) => (v && v.trim() ? v.replaceAll("_", " ").toLowerCase().replace(/^./, c => c.toUpperCase()) : NOT_RECORDED);
const isLayer = (f: FlockDetailData) => f.productionType === "LAYER" || String(f.species ?? "").toUpperCase() === "LAYER";
export const flockAgeDays = (f: Pick<FlockDetailData, "hatchDate" | "purchaseDate" | "startDate">, now = Date.now()) =>
  Math.max(0, Math.floor((now - new Date(f.hatchDate || f.purchaseDate || f.startDate).getTime()) / 86400000));

/**
 * One flock in detail (directive §42): identity, population and location from the flock records, where it came from,
 * and its plan. Read-only; changes go through the existing edit, mortality, close and delete actions.
 */
export function FlockDetail({ flock, onClose, onEdit, onRecordMortality, canEdit }: {
  flock: FlockDetailData | null; onClose: () => void; onEdit?: (id: string) => void; onRecordMortality?: (id: string) => void; canEdit: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (flock && !dialog.open) dialog.showModal();
    if (!flock && dialog.open) dialog.close();
  }, [flock]);
  if (!flock) return <dialog ref={ref} className="ui-dialog flock-detail" onClose={onClose} />;
  const layer = isLayer(flock);
  const live = flock.liveBirdCount;
  const location = flockLocation({ ...flock, liveBirdCount: live ?? null });
  const rows = (pairs: [string, string][]) => <dl className="flock-detail-list">{pairs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className={v === NOT_RECORDED ? "muted" : undefined}>{v}</dd></div>)}</dl>;
  return (
    <dialog ref={ref} className="ui-dialog flock-detail" aria-labelledby="flock-detail-title" onClose={onClose}>
      <div className="dialog-body">
        <div className="flock-detail-head">
          <div><h3 id="flock-detail-title">{flock.name}</h3><p>{layer ? "Layer flock" : "Broiler flock"}{layer && flock.layerStage ? " · " + text(flock.layerStage).toLowerCase() : ""} · {text(flock.status)} · day {flockAgeDays(flock)}</p></div>
          <button type="button" className="button" onClick={onClose} aria-label="Close flock details">Close</button>
        </div>

        <section aria-labelledby="fd-pop"><h4 id="fd-pop">Birds and location</h4>
          {rows([
            ["Live birds", live == null ? "Not known: " + (flock.liveBirdCountError ?? "the records do not add up") : live.toLocaleString()],
            ["Birds placed", flock.initialChicks.toLocaleString()],
            ...((flock.reservedBirds ?? 0) > 0 ? [["Reserved on open orders", `${flock.reservedBirds} (${flock.availableBirds} free to sell)`] as [string, string]] : []),
            ["Where", location ?? "House not set"],
          ])}
          {flock.houseWarning && <p className="notice">{flock.houseWarning}</p>}
          <p className="muted">From the flock records: birds placed and added, less losses, sales and moves.</p>
        </section>

        <section aria-labelledby="fd-src"><h4 id="fd-src">Where the flock came from</h4>
          {rows([
            ["Breed", text(flock.breed)], ["Strain or line", flock.strain?.trim() || NOT_RECORDED], ["Sex", text(flock.sex)],
            ["Hatchery or source", flock.hatchery?.trim() || NOT_RECORDED], ["Source lot", flock.sourceLot?.trim() || NOT_RECORDED],
            ["Placement quality", text(flock.placementQuality)], ["Hatch date", date(flock.hatchDate)], ["Purchase date", date(flock.purchaseDate)],
            ["Placed on", date(flock.startDate)], ["Price per chick", flock.chickCostMinor != null ? "BBD " + (flock.chickCostMinor / 100).toFixed(2) : NOT_RECORDED],
          ])}
          {flock.placementNotes?.trim() && <p>{flock.placementNotes}</p>}
        </section>

        <section aria-labelledby="fd-plan"><h4 id="fd-plan">{layer ? "Production" : "Harvest plan"}</h4>
          {layer ? rows([["Layer stage", text(flock.layerStage)]]) : rows([
            ["Target harvest age", flock.targetSlaughterAgeDays ? `${flock.targetSlaughterAgeDays} days` : NOT_RECORDED],
            ["Target live weight", flock.targetLiveWeightKg != null && flock.targetLiveWeightKg !== "" ? Number(flock.targetLiveWeightKg).toFixed(2) + " kg" : NOT_RECORDED],
            ["Approximate harvest date", date(flock.expectedSlaughter)],
          ])}
          {!layer && <p className="muted">A plan, not an instruction: harvest timing also follows the birds&apos; weights and any withdrawal hold.</p>}
        </section>

        <div className="ds-actions">
          {canEdit && flock.status === "ACTIVE" && onEdit && <button type="button" className="button" onClick={() => onEdit(flock.id)}>Edit flock</button>}
          {flock.status === "ACTIVE" && onRecordMortality && <button type="button" className="button" onClick={() => onRecordMortality(flock.id)}>Record mortality</button>}
          <a className="button" href={layer ? "/layers" : "/operations#records"}>{layer ? "Egg records" : "Flock records"}</a>
        </div>
      </div>
    </dialog>
  );
}
