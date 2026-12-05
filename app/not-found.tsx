import Link from "next/link";
import { PageState } from "@/components/page-states";

/** Directive §49: a page that does not exist, in the same design as the rest of Flockence. */
export default function NotFound() {
  return <PageState kicker="Not found" title="This page is not here"
    actions={<><Link className="button button-primary" href="/">Back to the farm overview</Link><Link className="button" href="/settings">Settings</Link></>}>
    The link may be old, or the page may have moved. Nothing on your farm has changed.
  </PageState>;
}
