import type { Metadata } from "next";
import { PartnerContinue } from "@/components/partner-forms";

export const metadata: Metadata = { title: "Continue · Flockence AgriData Studio", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function PartnerContinuePage() {
  return <PartnerContinue />;
}
