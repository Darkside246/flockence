"use client";

import { useRef, useState } from "react";
import type { SavedInspection } from "@/components/vision-glance";
import styles from "./vision-report-photo.module.css";

type Mark = { box: number[]; label?: string };

function boxesOnPhoto(assessment: SavedInspection["visionAssessment"], showBirds: boolean) {
  const flagged = (assessment?.photo?.flagged ?? []).map(({ box, where }, i) => ({ box, label: `Check ${i + 1} · ${where}` }));
  const still = (assessment?.detector?.still ?? []).map(({ box, where }) => ({ box, label: `Still between frames · ${where}` }));
  const birds: Mark[] = showBirds ? (assessment?.photo?.birds ?? []).map((box) => ({ box })) : [];
  return [...birds, ...still, ...flagged].filter(({ box }) => Array.isArray(box) && box.length === 4
    && box.every((edge) => Number.isFinite(edge) && edge >= 0 && edge <= 1)
    && box[2] > box[0] && box[3] > box[1]);
}

export function VisionReportPhoto({ imageUrl, assessment }: {
  imageUrl: string;
  assessment: SavedInspection["visionAssessment"];
}) {
  const [showBirds, setShowBirds] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [size, setSize] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const marks = boxesOnPhoto(assessment, showBirds);

  function picture() {
    return <div className={styles.picture}>
      <img src={imageUrl} alt="Farm Vision report photo" onLoad={(event) => {
        const { naturalWidth, naturalHeight } = event.currentTarget;
        setSize(`${naturalWidth} × ${naturalHeight} px`);
      }} />
      {marks.map(({ box: [left, top, right, bottom], label }, i) => (
        <span key={i} aria-hidden="true" className={label ? styles.flagged : styles.box}
          style={{ left: `${left * 100}%`, top: `${top * 100}%`, width: `${(right - left) * 100}%`, height: `${(bottom - top) * 100}%` }}>
          {label && <span>{label.split(" · ")[0]}</span>}
        </span>
      ))}
    </div>;
  }

  return <figure className={styles.figure}>
    {picture()}
    <figcaption>
      <div className={styles.controls}>
        <button type="button" className="button" onClick={() => {
          setExpanded(true);
          dialog.current?.showModal();
        }}>Enlarge photo</button>
        <a className="button" href={imageUrl} target="_blank" rel="noreferrer">Open original photo</a>
        {Boolean(assessment?.photo?.birds.length) && <label>
          <input type="checkbox" checked={showBirds} onChange={(event) => setShowBirds(event.target.checked)} /> Show all detected birds
        </label>}
        {size && <small>{size}</small>}
      </div>
      {marks.some(({ label }) => label) && <p>Orange boxes mark birds to check in person. Positions are approximate.</p>}
      {assessment?.photo?.flagged?.length ? <ul className={styles.locations}>
        {assessment.photo.flagged.map(({ where }, i) => <li key={i}>Check {i + 1} · {where}</li>)}
      </ul> : null}
      {!assessment?.photo && !marks.length && <p>No bird markers were saved for this photo.</p>}
    </figcaption>
    <dialog ref={dialog} className={styles.dialog} aria-label="Enlarged report photo" onClose={() => setExpanded(false)}>
      <button type="button" className="button" onClick={() => dialog.current?.close()}>Close photo</button>
      {expanded && picture()}
    </dialog>
  </figure>;
}
