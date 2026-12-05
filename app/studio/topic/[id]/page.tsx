"use client";

import Link from "next/link";
import { use, useMemo } from "react";
import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";
import { DashboardGrid } from "@/components/studio/dashboard-view";
import { DemoBanner } from "@/components/studio/page-parts";
import { ExportMenu } from "@/components/studio/export-menu";
import { topics } from "@/lib/studio-templates";
import { StudioPageState } from "@/components/studio/page-state";

export default function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { meta } = useStudio();
  const topic = useMemo(() => topics().find((t) => t.id === id), [id]);
  if (!topic) return <StudioPageState title="This Studio page does not exist">There is no topic page with this address. Use the menu or search to find what you need.</StudioPageState>;
  return <>
    <header className="st-page-head">
      <div><h1>{topic.title}</h1><p>{topic.intro}</p>
        <div className="st-page-meta"><span className="st-badge">Participants only</span><span>Methodology <span className="st-mono">v{meta.methodologyVersion}</span></span></div></div>
      <div className="st-page-actions">
        <ExportMenu items={topic.dashboard.widgets.filter((w) => w.query).map((w) => ({ id: w.id, title: w.title, query: w.query! }))} title={topic.title} source="items" />
        <Link className="st-btn st-btn-primary" href={`/studio/builder?template=${topic.id}`}><Icon name="edit" />Customise</Link>
      </div>
    </header>
    <DemoBanner />
    <DashboardGrid widgets={topic.dashboard.widgets} />
  </>;
}
