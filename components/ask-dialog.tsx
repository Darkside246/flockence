"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Ask = { title: string; label: string; kind?: "text" | "number"; initial?: string; min?: number; max?: number; minLength?: number; confirm?: string; danger?: boolean; detail?: string };

/**
 * A proper dialog in place of window.prompt: same look as the other Flockence dialogs, keyboard and screen-reader
 * friendly. `const [ask, dialog] = useAsk();` then `const value = await ask({ ... })` gives the text, or null if kept.
 */
export function useAsk(): [(q: Ask) => Promise<string | null>, React.ReactElement] {
  const [question, setQuestion] = useState<Ask | null>(null);
  const resolver = useRef<((v: string | null) => void) | null>(null);
  const ask = useCallback((q: Ask) => new Promise<string | null>((resolve) => { resolver.current = resolve; setQuestion(q); }), []);
  const close = (value: string | null) => { resolver.current?.(value); resolver.current = null; setQuestion(null); };
  return [ask, <AskDialog key="ask" question={question} onDone={close} />];
}

function AskDialog({ question, onDone }: { question: Ask | null; onDone: (v: string | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState("");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (question && !d.open) { setValue(question.initial ?? ""); d.showModal(); }
    if (!question && d.open) d.close();
  }, [question]);
  const valid = question ? (question.kind === "number"
    ? value !== "" && Number.isFinite(Number(value)) && (question.min == null || Number(value) >= question.min) && (question.max == null || Number(value) <= question.max)
    : value.trim().length >= (question.minLength ?? 3)) : false;
  function submit(e: FormEvent) { e.preventDefault(); if (valid) onDone(question?.kind === "number" ? value : value.trim()); }
  return <dialog ref={ref} className="ui-dialog" aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); onDone(null); }}>
    {question && <form onSubmit={submit}>
      <h3 id="ask-title">{question.title}</h3>
      {question.detail && <p>{question.detail}</p>}
      <label>{question.label}<input type={question.kind === "number" ? "number" : "text"} value={value} onChange={(e) => setValue(e.target.value)} min={question.min} max={question.max} step={question.kind === "number" ? 1 : undefined} maxLength={300} autoFocus required /></label>
      <div className="dialog-actions">
        <button type="button" onClick={() => onDone(null)}>Keep as it is</button>
        <button type="submit" className={"button " + (question.danger ? "button-danger" : "button-primary")} disabled={!valid}>{question.confirm ?? "OK"}</button>
      </div>
    </form>}
  </dialog>;
}
