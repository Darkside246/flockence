"use client";
import { useEffect, useState } from "react";
export function OriyaConnection() {
  const [connection, setConnection] = useState<{connected: boolean; farmLinkId?: string; oriyaUrl?: string} | null>(null);
  useEffect(() => {
    fetch("/api/integrations/oriya/connection", {cache: "no-store"}).then(r => r.ok ? r.json() : null).then(setConnection).catch(() => setConnection(null));
  }, []);
  if (!connection?.connected) return null;
  return <section className="card"><h2>Connected to Oriya</h2>
    <p>Farm Link ID: <strong style={{overflowWrap: "anywhere"}}>{connection.farmLinkId}</strong></p>
    <p>The same ID appears in your linked Oriya business.</p>
    <a className="button" href={connection.oriyaUrl}>Open Oriya</a>
  </section>;
}
