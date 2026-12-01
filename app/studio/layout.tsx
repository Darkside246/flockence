import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter/index.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./studio.css";
import { StudioShell } from "@/components/studio/studio-shell";

export const metadata: Metadata = { title: "AgriData Intelligence Studio · Flockence", robots: { index: false, follow: false } };

/** The Studio has its own shell; the fonts and styles load only on Studio pages. */
export default function StudioLayout({ children }: { children: ReactNode }) {
  return <StudioShell>{children}</StudioShell>;
}
