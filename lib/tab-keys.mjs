// Directive §56: tabs answer to the keys screen-reader and keyboard users expect (WAI-ARIA tabs pattern). Left and
// Right move to the previous or next tab, wrapping round; Home and End go to the first and last. The tab that gets
// focus is also chosen, as a click would, so the panel follows. Disabled tabs are skipped.

const KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End"]);

/** The index to move to, or -1 to leave the key alone. */
export function nextTabIndex(key, current, count) {
  if (!KEYS.has(key) || count < 1) return -1;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const from = current < 0 ? 0 : current;
  return key === "ArrowRight" ? (from + 1) % count : (from - 1 + count) % count;
}

/**
 * onKeyDown for any element with role="tablist".
 * @param {{ key: string, currentTarget: Element, target: EventTarget | null, preventDefault: () => void }} event
 */
export function tabListKeys(event) {
  const tabs = [...event.currentTarget.querySelectorAll('[role="tab"]')].filter((t) => !t.disabled && t.getAttribute("aria-disabled") !== "true");
  const index = nextTabIndex(event.key, tabs.indexOf(event.target), tabs.length);
  if (index < 0) return;
  event.preventDefault();
  tabs[index].focus();
  tabs[index].click();
}
