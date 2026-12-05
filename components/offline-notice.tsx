"use client";

import { useSyncExternalStore } from "react";
import { OFFLINE_MESSAGE } from "@/lib/connection.mjs";

const subscribe = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => { window.removeEventListener("online", change); window.removeEventListener("offline", change); };
};

/**
 * Directive §55, "clear offline states": one notice on every page while the phone has no connection, in words and not
 * colour alone. It is announced once as a status, and goes away by itself when the connection returns.
 */
export function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return <p className="offline-notice" role="status"><strong>No connection.</strong> {OFFLINE_MESSAGE}</p>;
}
