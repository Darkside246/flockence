// Directive §52: "Do not trigger duplicate submission." A double tap, a second Enter or a slow connection must not save
// the same sale, death or flock twice. A gate runs one submission at a time: while one is in flight, another submit of
// the same form is ignored (and its native submit prevented, so the page does not reload). The server's own checks and
// submissionIds stay as they are; this stops the second request being sent at all.

/** @param {(busy: boolean) => void} [onChange] told when a submission starts and ends (to disable the button) */
export function createSubmitGate(onChange = () => {}) {
  let running = false;
  return {
    get busy() { return running; },
    /**
     * @template {any[]} A
     * @param {(...args: A) => unknown} handler the form's submit handler (sync or async)
     * @returns {(...args: A) => Promise<void>}
     */
    wrap(handler) {
      return async (...args) => {
        if (running) { args[0]?.preventDefault?.(); return; }
        running = true; onChange(true);
        try { await handler(...args); } finally { running = false; onChange(false); }
      };
    },
  };
}
