"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/studio/icons";
import type { Dimension, Measure, Period } from "@/lib/studio-rules.mjs";

export type StudioMeta = {
  user: { name: string; role: string };
  access: { kind: "STEWARD" | "PARTNER"; role: "STEWARD" | "ANALYST" | "VIEWER"; partner: { id: string; name: string } | null; partnerAccount?: boolean };
  shareTargets: Array<{ id: string; name: string }>;
  measures: Measure[]; dimensions: Dimension[]; grains: string[];
  presets: Record<string, Period>;
  scopes: Array<{ id: string; name: string; status?: string; datasets?: string[] }>;
  catalogue: Array<{ id: string; name: string; grain: string; unit: string; source: string; frequency: string; quality: string[]; limitations: string[]; allowedUse: string }>;
  ai: { available: boolean }; methodologyVersion: string; rules: { minFarms: number; dominanceShare: number; publicationDelayDays: number };
};
type Ctx = { meta: StudioMeta; scope: string; setScope: (s: string) => void; theme: "dark" | "light"; demo: boolean };
const StudioContext = createContext<Ctx | null>(null);
export const useStudio = () => { const c = useContext(StudioContext); if (!c) throw new Error("Studio context missing"); return c; };

const NAV: Array<{ label: string; items: Array<{ href: string; text: string; icon: string }> }> = [
  { label: "AgriData", items: [
    { href: "/studio", text: "Overview", icon: "overview" },
    { href: "/studio/explorer", text: "Data Explorer", icon: "explorer" },
    { href: "/studio/builder", text: "My Dashboards", icon: "dashboards" },
    { href: "/studio/catalogue", text: "Data Catalogue", icon: "catalogue" },
  ] },
  { label: "Industry intelligence", items: [
    { href: "/studio/topic/production", text: "Poultry Production", icon: "production" },
    { href: "/studio/topic/population", text: "Flock Population", icon: "population" },
    { href: "/studio/topic/feed", text: "Feed and Inputs", icon: "feed" },
    { href: "/studio/topic/slaughter", text: "Slaughter and Processing", icon: "slaughter" },
    { href: "/studio/topic/geography", text: "Farm Geography", icon: "geography" },
    { href: "/studio/official", text: "Official Statistics", icon: "sources" },
  ] },
  { label: "Data governance", items: [
    { href: "/studio/governance", text: "Data Quality", icon: "quality" },
    { href: "/studio/governance/publishing", text: "Publishing and Exports", icon: "publishing" },
    { href: "/studio/governance/audit", text: "Audit History", icon: "audit" },
  ] },
  { label: "System", items: [{ href: "/studio/help", text: "Help and Documentation", icon: "help" }] },
];
const allLinks = NAV.flatMap((g) => g.items);

function readPref(key: string, fallback: string) { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } }
function writePref(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } }

/**
 * The Studio's own shell: sidebar (collapsible; a drawer below 1024px), compact top bar with breadcrumb, search, the data
 * scope, theme and contrast, and the signed-in steward. Loads what the Studio may offer this user once.
 */
export function StudioShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/studio";
  const [meta, setMeta] = useState<StudioMeta | null>(null);
  const [gate, setGate] = useState<{ status: number; message: string } | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [contrast, setContrast] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [scope, setScopeState] = useState("INTERNAL");

  useEffect(() => {
    setTheme(readPref("flockence.studio.theme", "light") === "dark" ? "dark" : "light");
    setContrast(readPref("flockence.studio.contrast", "") === "high");
    setCollapsed(readPref("flockence.studio.collapsed", "") === "true");
    setScopeState(readPref("flockence.studio.scope", "INTERNAL"));
  }, []);
  useEffect(() => { setDrawer(false); }, [pathname]);
  useEffect(() => {
    let live = true;
    fetch("/api/studio/meta", { cache: "no-store" }).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!live) return;
      if (!r.ok) setGate({ status: r.status, message: d.error || "The Studio could not be opened." }); else setMeta(d);
    }).catch(() => live && setGate({ status: 0, message: "The Studio could not be reached. Check the connection and try again." }));
    return () => { live = false; };
  }, []);

  const setScope = useCallback((s: string) => { setScopeState(s); writePref("flockence.studio.scope", s); }, []);
  // A remembered scope that is no longer offered falls back to the first one offered (a partner has no all-farms scope).
  const validScope = meta?.scopes.some((s) => s.id === scope) ? scope : meta?.scopes[0]?.id ?? "INTERNAL";
  const ctx = useMemo<Ctx | null>(() => meta ? { meta, scope: validScope, setScope, theme, demo: validScope === "DEMO" } : null, [meta, validScope, setScope, theme]);
  const current = [...allLinks].sort((a, b) => b.href.length - a.href.length).find((l) => pathname === l.href || pathname.startsWith(l.href + "/")) ?? allLinks[0];

  const rootProps = { className: "studio", "data-st-theme": theme, "data-st-contrast": contrast ? "high" : undefined, "data-st-collapsed": String(collapsed), "data-st-drawer": drawer ? "open" : undefined };

  if (gate) return <div {...rootProps} style={{ display: "block" }}>
    <main id="main" className="st-gate"><section className="st-card" role="alert">
      <span className="st-brand-mark"><Icon name="leaf" /></span>
      <h1 className="st-gate-title">AgriData Intelligence Studio</h1>
      <p className="st-gate-text">{gate.message}</p>
      {gate.status === 401 || gate.status === 403 ? <div className="st-gate-actions">
        <a className="st-btn st-btn-primary" href="/partners">Partner organisation: sign in with your work email</a>
        <a className="st-btn" href="/login?next=%2Fstudio">Flockence farm account or data steward</a>
      </div> : <Link className="st-btn" href="/">Back to Flockence</Link>}
    </section></main>
  </div>;

  return <div {...rootProps}>
    <div className="st-brand">
      <span className="st-brand-mark"><Icon name="leaf" /></span>
      <span className="st-brand-name"><strong>Flockence</strong><span>AgriData Intelligence Studio</span></span>
    </div>

    <aside className="st-side" aria-label="Studio navigation">
      <nav className="st-nav">
        {NAV.filter((g) => g.label !== "Data governance" || !meta || meta.access.kind === "STEWARD").map((g) => <div className="st-nav-group" key={g.label}>
          <div className="st-nav-label">{g.label}</div>
          {g.items.map((l) => <Link key={l.href} href={l.href} className="st-nav-link" aria-current={current.href === l.href ? "page" : undefined} title={collapsed ? l.text : undefined}>
            <Icon name={l.icon} /><span className="st-nav-text">{l.text}</span>
          </Link>)}
        </div>)}
      </nav>
      <div className="st-side-foot">
        <button type="button" className="st-collapse" onClick={() => { setCollapsed((c) => { writePref("flockence.studio.collapsed", String(!c)); return !c; }); }} aria-label={collapsed ? "Expand the sidebar" : "Collapse the sidebar"} aria-expanded={!collapsed}>
          <Icon name="chevron" /><span className="st-nav-text">Collapse</span>
        </button>
      </div>
    </aside>

    <header className="st-top">
      <button type="button" className="st-icon-btn st-menu-btn" aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" /></button>
      <div className="st-crumbs" aria-label="Breadcrumb"><span>Studio</span><span aria-hidden="true">/</span><strong>{current.text}</strong></div>
      {meta && <StudioSearch meta={meta} />}
      <div className="st-top-tools">
        {meta && <label className={"st-context st-hide-sm" + (validScope === "DEMO" ? " is-demo" : "")} title="Which farms' data the figures come from">
          <i aria-hidden="true" /><span className="st-sr">Data scope</span>
          <select value={validScope} onChange={(e) => setScope(e.target.value)} style={{ border: 0, background: "transparent", fontWeight: 600, fontSize: 12, cursor: "pointer" }}>
            {meta.scopes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>}
        <button type="button" className="st-icon-btn" aria-pressed={contrast} onClick={() => { setContrast((c) => { writePref("flockence.studio.contrast", !c ? "high" : ""); return !c; }); }} title="Increase contrast" aria-label="Increase contrast"><Icon name="contrast" /></button>
        <button type="button" className="st-icon-btn" onClick={() => { const next = theme === "dark" ? "light" : "dark"; setTheme(next); writePref("flockence.studio.theme", next); }} title={theme === "dark" ? "Light theme" : "Dark theme"} aria-label={theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme"}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>
        <Link className="st-icon-btn st-hide-sm" href="/studio/help" aria-label="Help and documentation" title="Help"><Icon name="help" /></Link>
        <div className="st-user">
          <span className="st-avatar" aria-hidden="true">{(meta?.user.name ?? "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
          <span className="st-user-text"><strong>{meta?.user.name ?? "Loading…"}</strong><span>{meta?.user.role ?? ""}</span></span>
          {meta?.access.partnerAccount && <button type="button" className="st-icon-btn" title="Sign out" aria-label="Sign out" onClick={() => { void fetch("/api/partners/sign-out", { method: "POST" }).finally(() => window.location.assign("/partners")); }}><Icon name="left" /></button>}
        </div>
      </div>
    </header>

    <main id="main" className="st-main" tabIndex={-1} onClick={() => drawer && setDrawer(false)}>
      {ctx ? <StudioContext.Provider value={ctx}>{children}</StudioContext.Provider> : <ShellSkeleton />}
    </main>
  </div>;
}

function ShellSkeleton() {
  return <div aria-busy="true" aria-label="Loading the Studio">
    <div className="st-skeleton" style={{ height: 34, width: 260, marginBottom: 12 }} />
    <div className="st-skeleton" style={{ height: 16, width: 420, marginBottom: 28 }} />
    <div className="st-kpis">{Array.from({ length: 5 }, (_, i) => <div key={i} className="st-skeleton" style={{ height: 168, borderRadius: 16 }} />)}</div>
    <div className="st-grid"><div className="st-span-8 st-skeleton" style={{ height: 420, borderRadius: 16 }} /><div className="st-span-4 st-skeleton" style={{ height: 420, borderRadius: 16 }} /></div>
  </div>;
}

/** Global search across measures, datasets and pages; Enter or a click opens the result. */
function StudioSearch({ meta }: { meta: StudioMeta }) {
  const router = useRouter();
  const [text, setText] = useState(""), [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const results = useMemo(() => {
    const t = text.trim().toLowerCase();
    if (t.length < 2) return [];
    return [
      ...meta.measures.filter((m) => (m.name + " " + m.definition).toLowerCase().includes(t)).map((m) => ({ key: "m" + m.id, title: m.name, note: `Measure · ${m.unit}`, href: `/studio/explorer?measure=${m.id}` })),
      ...meta.catalogue.filter((d) => (d.name + " " + d.grain).toLowerCase().includes(t)).map((d) => ({ key: "d" + d.id, title: d.name, note: `Dataset · ${d.frequency}`, href: `/studio/catalogue#${d.id}` })),
      ...allLinks.filter((l) => l.text.toLowerCase().includes(t)).map((l) => ({ key: "p" + l.href, title: l.text, note: "Page", href: l.href })),
    ].slice(0, 8);
  }, [text, meta]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const go = (href: string) => { setOpen(false); setText(""); router.push(href); };
  return <div className="st-search" ref={box} role="search">
    <Icon name="search" />
    <input type="search" value={text} placeholder="Search measures, datasets and pages" aria-label="Search the Studio"
      onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
      onKeyDown={(e) => { if (e.key === "Enter" && results[0]) go(results[0].href); if (e.key === "Escape") setOpen(false); }} />
    {open && results.length > 0 && <ul className="st-search-results">{results.map((r) => <li key={r.key}><button type="button" onClick={() => go(r.href)}><strong>{r.title}</strong><small>{r.note}</small></button></li>)}</ul>}
  </div>;
}
