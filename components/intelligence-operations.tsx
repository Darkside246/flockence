"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/auth-gate";
import { currentIntelligenceOperation, visibleIntelligenceOperations } from "@/lib/intelligence-operations.mjs";

/** Directive §47: one sub-navigation across performance, planning, trace, reports and farm data. */
export function IntelligenceNav() {
  const session = useSession();
  const pathname = usePathname() || "";
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const current = currentIntelligenceOperation(pathname, hash);
  return <nav className="workspace-nav no-print" aria-label="Intelligence and reports">
    {visibleIntelligenceOperations(session).map((op) => <a key={op.key} href={op.href} aria-current={op.key === current ? "page" : undefined}>{op.label}</a>)}
  </nav>;
}
