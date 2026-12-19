"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Nav } from "@/components/nav";
import type { SetupGuide, SetupStep } from "@/lib/setup-guide-rules.mjs";
import { LEARNING_NOTE } from "@/lib/setup-guide-rules.mjs";
import { HELP_GROUPS, HELP_TOPICS, pageName } from "@/lib/help-topics.mjs";
import "./guide.css";

/**
 * Guide & help: the farm's own set-up checklist (ticked from its records, the same guide that goes out by email and
 * WhatsApp) and plain "How do I…" help. Read-only for everyone; the only action emails the guide to the reader.
 */
const statusOf = (s: SetupStep) => (s.done === true ? { text: "Done", tone: "ok" } : s.done === false ? { text: "To do", tone: "warn" } : { text: "When a flock is in", tone: "info" });

export default function GuidePage() {
  const [guide, setGuide] = useState<SetupGuide | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [mail, setMail] = useState<{ busy: boolean; text: string; error: boolean }>({ busy: false, text: "", error: false });
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetch("/api/setup-guide", { signal: controller.signal, cache: "no-store" })
      .then(async (r) => { if (!r.ok) throw new Error(); setGuide((await r.json()).guide); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [retry]);

  async function emailMe() {
    setMail({ busy: true, text: "", error: false });
    try {
      const r = await fetch("/api/setup-guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const body = await r.json().catch(() => ({}));
      setMail(r.ok ? { busy: false, text: "Sent. Check your email.", error: false } : { busy: false, text: body.error ?? "Could not send the guide.", error: true });
    } catch {
      setMail({ busy: false, text: "Could not send the guide. Check your connection.", error: true });
    }
  }

  const topics = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    // Feed counts can be switched off on this server; then its step is not in the guide and its page has nothing to open.
    const counts = !guide || guide.steps.some((s) => s.id === "STOCK_COUNT");
    return HELP_TOPICS.filter((t) => (counts || t.id !== "stock-count") && words.every((w) => (t.q + " " + t.steps.join(" ")).toLowerCase().includes(w)));
  }, [query, guide]);
  const next = guide ? guide.next.map((id) => guide.steps.find((s) => s.id === id)).filter((s): s is SetupStep => Boolean(s)) : [];
  const percent = guide && guide.total ? Math.round((guide.doneCount / guide.total) * 100) : 0;

  return <div className="shell">
    <header className="topbar"><div className="brand"><div><h1>Guide &amp; help</h1><p>How to set up Flockence for your farm, what to record each day, and answers to common questions.</p></div></div></header>
    <Nav />
    <main id="main" tabIndex={-1} className="main guide-page">
      <section className="ds-card" aria-labelledby="guide-progress">
        <div className="ds-card-head"><h2 id="guide-progress">Your set-up</h2>
          <button type="button" className="button" disabled={mail.busy} onClick={() => void emailMe()}>{mail.busy ? "Sending…" : "Email me this guide"}</button></div>
        <div className="ds-card-body ds-stack">
          {mail.text && <p role={mail.error ? "alert" : "status"} className={mail.error ? "notice-danger" : "ops-message"}>{mail.text}</p>}
          {failed ? <div className="ds-error"><strong role="alert">The guide could not be loaded.</strong><div className="ds-actions"><button type="button" className="button" onClick={() => setRetry(retry + 1)}>Try again</button></div></div>
            : !guide ? <div aria-busy="true"><p role="status">Loading your guide…</p><span className="ds-skeleton" /></div>
            : <>
              <p className="guide-count"><strong>{guide.doneCount} of {guide.total}</strong> set-up steps done</p>
              <div className="guide-bar" role="progressbar" aria-valuemin={0} aria-valuemax={guide.total} aria-valuenow={guide.doneCount} aria-label="Set-up steps done"><span style={{ width: percent + "%" }} /></div>
              <p className="ds-field-hint">Steps are ticked from your own records. Daily steps are ticked when they were done in the last few days.</p>
            </>}
        </div>
      </section>

      {next.length > 0 && <section aria-labelledby="guide-next">
        <h2 id="guide-next" className="ds-section-title">Do these next</h2>
        <div className="guide-next">{next.map((s, i) => <article key={s.id} className="ds-card guide-next-card">
          <div className="ds-card-body ds-stack">
            <h3><span className="guide-num" aria-hidden="true">{i + 1}</span><span>{s.title}{s.optional && " (optional)"}</span></h3>
            <p>{s.why}</p>
            <ul>{s.how.map((h) => <li key={h}>{h}</li>)}</ul>
          </div>
          <div className="ds-card-foot"><Link className="button button-primary" href={s.where}>Open {pageName(s.where)}</Link></div>
        </article>)}</div>
      </section>}

      {guide && <section className="ds-card" aria-labelledby="guide-all">
        <div className="ds-card-head"><h2 id="guide-all">All steps</h2></div>
        <ol className="guide-steps">{guide.steps.map((s) => {
          const st = statusOf(s);
          return <li key={s.id}><details>
            <summary><span className="guide-step-title">{s.title}{s.optional && " (optional)"}</span><span className={"ds-chip " + st.tone}>{st.text}</span></summary>
            <div className="guide-step-body"><p>{s.why}</p><ul>{s.how.map((h) => <li key={h}>{h}</li>)}</ul><div className="ds-actions"><Link className="button" href={s.where}>Open {pageName(s.where)}</Link></div></div>
          </details></li>;
        })}</ol>
        <div className="ds-card-body guide-learn"><p><strong>How Flockence learns your farm.</strong> {LEARNING_NOTE}</p></div>
      </section>}

      <section className="ds-card" aria-labelledby="guide-help">
        <div className="ds-card-head guide-help-head"><h2 id="guide-help">How do I…</h2>
          <label className="guide-search"><span className="sr-only">Search help</span><input type="search" placeholder="Search help, for example weigh" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
        <div className="ds-card-body ds-stack">
          {topics.length === 0 && <p role="status">No help matches “{query}”. Try fewer words.</p>}
          {HELP_GROUPS.map((group) => {
            const items = topics.filter((t) => t.group === group);
            if (!items.length) return null;
            return <div key={group} className="guide-help-group"><h3>{group}</h3>
              {items.map((t) => <details key={t.id} className="guide-topic"><summary>{t.q}</summary>
                <div className="guide-step-body"><ol>{t.steps.map((step) => <li key={step}>{step}</li>)}</ol>
                  {t.where !== "/guide" && <div className="ds-actions"><Link className="button" href={t.where}>Open {pageName(t.where)}</Link></div>}</div>
              </details>)}
            </div>;
          })}
        </div>
      </section>
    </main>
  </div>;
}
