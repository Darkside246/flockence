import { accountCaptchaMode, accountCaptchaSiteKey } from "@/lib/signup-captcha";
import { Shell, SignupForm } from "@/components/auth-form";

import Link from "next/link";
import { freeSignupEnabled } from "@/lib/free-signup-enabled";

export const dynamic = "force-dynamic";

export default function SignupPage() {
  // Directive §35: the chooser uses the same split-screen layout as every other sign-in page.
  if (freeSignupEnabled()) return <Shell title="Join Flockence" subtitle="Create your own farm or use an invitation to join an existing one.">
    <div className="form auth-choices">
      <Link href="/signup/free" className="button button-primary">Start a Free farm</Link>
      <Link href="/signup/invited" className="button auth-alt-button">Use an invitation or owner setup code</Link>
      <div className="auth-links"><span>Already have an account?</span><Link href="/login">Sign in</Link></div>
    </div>
  </Shell>;
  return <SignupForm captchaSiteKey={accountCaptchaSiteKey()} captchaMode={accountCaptchaMode()} />;
}
