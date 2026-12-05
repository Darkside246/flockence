"use client";
import Link from "next/link";
import { PageState } from "@/components/page-states";

/**
 * Directive §49: a page that failed to show. It says so plainly, offers to try again, and shows no technical detail
 * (the digest is the only reference, for support). Anything not yet saved on that page may need entering again.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <PageState kicker="Something went wrong" title="This page could not be shown"
    actions={<><button type="button" className="button button-primary" onClick={() => reset()}>Try again</button><Link className="button" href="/">Back to the farm overview</Link></>}>
    This does not undo anything already saved. Anything not yet saved on this page may need entering again.{error.digest ? ` Reference: ${error.digest}.` : ""}
  </PageState>;
}
