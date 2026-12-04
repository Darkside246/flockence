"use client";
import { usePathname } from "next/navigation";
import { LAYER_OPERATIONS, currentLayerOperation } from "@/lib/layer-operations.mjs";

/** Directive §43: one sub-navigation across the existing egg pages (collection, packing, stock, history, indicators). */
export function LayerOpsNav() {
  const pathname = usePathname() || "";
  const current = currentLayerOperation(pathname);
  return <nav className="layer-ops-nav" aria-label="Layer operations">
    {LAYER_OPERATIONS.map((op) => <a key={op.key} href={op.href} aria-current={op.key === current ? "page" : undefined}>{op.label}</a>)}
  </nav>;
}
