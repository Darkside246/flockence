"use client";

import Link from "next/link";
import { StudioPageState } from "@/components/studio/page-state";

/** A page inside the Studio failed. The shell and menu stay; nothing published or saved is undone. */
export default function StudioError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <StudioPageState title="This page could not be shown"
    actions={<><button type="button" className="st-btn st-btn-primary" onClick={reset}>Try again</button><Link className="st-btn" href="/studio">Back to the overview</Link></>}>
    Nothing already saved or published is affected. If it keeps happening, tell the Flockence data steward.
  </StudioPageState>;
}
