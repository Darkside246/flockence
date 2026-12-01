import type { Metadata } from "next";
import { accountCaptchaMode, accountCaptchaSiteKey } from "@/lib/signup-captcha";
import { PartnerStart } from "@/components/partner-forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "AgriData Studio for partners · Flockence", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function PartnersPage() {
  return <PartnerStart captchaSiteKey={accountCaptchaSiteKey()} captchaMode={accountCaptchaMode()} />;
}
