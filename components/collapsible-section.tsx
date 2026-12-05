"use client";

import { useEffect, useId, useState, type ReactNode } from "react";

/** The event "Open all" / "Close all" sends; every collapsible section on the page follows it. */
export const COLLAPSE_ALL_EVENT = "flockence:collapse-all";

const read = (key: string): boolean | null => {
  try { const v = window.localStorage.getItem(key); return v === "1" ? true : v === "0" ? false : null; } catch { return null; }
};
const write = (key: string, open: boolean) => { try { window.localStorage.setItem(key, open ? "1" : "0"); } catch { /* private mode: not remembered */ } };

/**
 * A section that opens and closes (owner, 4 Dec 2026), as the WAI-ARIA disclosure pattern: the heading holds a button
 * with aria-expanded, so keyboards and screen readers say whether it is open. Rules:
 * - Each person's choice is remembered on this device (storageKey), so a section stays the way they left it.
 * - The content is only rendered while open, so a closed section (cameras, charts) loads nothing in the background.
 * - The closed heading still shows its hint, so people know what is inside without opening it.
 * Sections that must never be hidden (alerts, the action queue) are simply not wrapped in this.
 */
export function CollapsibleSection({ storageKey, defaultOpen, heading, hint, level = 2, className, children }: {
  storageKey: string; defaultOpen: boolean; heading: ReactNode; hint?: ReactNode; level?: 2 | 3; className?: string; children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  // Read the remembered choice after the first render, so the server and browser render the same page.
  useEffect(() => { const saved = read(storageKey); if (saved !== null) setOpen(saved); }, [storageKey]);
  useEffect(() => {
    const all = (e: Event) => { const next = Boolean((e as CustomEvent<boolean>).detail); setOpen(next); write(storageKey, next); };
    window.addEventListener(COLLAPSE_ALL_EVENT, all);
    return () => window.removeEventListener(COLLAPSE_ALL_EVENT, all);
  }, [storageKey]);
  const toggle = () => setOpen((was) => { write(storageKey, !was); return !was; });
  const H = level === 2 ? "h2" : "h3";
  return <section className={"collapsible" + (className ? " " + className : "")} data-open={open || undefined}>
    <div className="collapsible-head">
      <H className="collapsible-title"><button type="button" aria-expanded={open} aria-controls={id + "-body"} onClick={toggle}>
        <span className="collapsible-chevron" aria-hidden="true" />{heading}
      </button></H>
      {hint && <p className="collapsible-hint">{hint}</p>}
    </div>
    <div id={id + "-body"} className="collapsible-body" hidden={!open}>{open ? children : null}</div>
  </section>;
}

/** "Open all" and "Close all" for every collapsible section on the page. */
export function CollapseAllControls() {
  const send = (open: boolean) => window.dispatchEvent(new CustomEvent(COLLAPSE_ALL_EVENT, { detail: open }));
  return <div className="collapse-all ds-actions" role="group" aria-label="Sections">
    <button type="button" className="button ds-btn-sm ds-btn-ghost" onClick={() => send(true)}>Open all</button>
    <button type="button" className="button ds-btn-sm ds-btn-ghost" onClick={() => send(false)}>Close all</button>
  </div>;
}
