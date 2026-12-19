"use client";
import { useState } from "react";

/** What a form says after Save, shown beside that form's button: green for saved, red (and announced at once) for a problem. */
export function useSaveNote() {
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  return {
    note: note && <p className={(note.error ? "notice-danger" : "ops-message") + " save-note"} role={note.error ? "alert" : "status"}>{note.text}</p>,
    say: (text: string) => setNote({ text, error: false }),
    fail: (text: string) => setNote({ text, error: true }),
    clear: () => setNote(null),
  };
}
