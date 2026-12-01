import { periodPreset, type Dashboard, type Query, type Widget } from "@/lib/studio-rules.mjs";

/**
 * Curated dashboards: the topic pages, and starting points in the builder. Built from approved measures only; every
 * figure still goes through the publishing rules when shown.
 */
const q = (measure: string, over: Partial<Query> = {}, now = new Date()): Query => ({ measure, period: periodPreset("published_12m", now), grain: "month", groupBy: null, filters: {}, compare: null, ...over });
const w = (id: string, kind: Widget["kind"], span: Widget["span"], title: string, query?: Query, chart?: Widget["chart"], text?: string): Widget => ({ id, kind, span, title, ...(query ? { query } : {}), ...(chart ? { chart } : {}), ...(text ? { text } : {}) });

export type Topic = { id: string; title: string; intro: string; dashboard: Dashboard };

export function topics(now = new Date()): Topic[] {
  return [
    { id: "production", title: "Poultry Production", intro: "Live birds, slaughter output and dressed weight on participating farms, month by month.", dashboard: { id: "t-production", name: "Poultry production", widgets: [
      w("p1", "kpi", 3, "Live birds", q("live_birds", {}, now)), w("p2", "kpi", 3, "Birds slaughtered", q("slaughtered", {}, now)), w("p3", "kpi", 3, "Dressed weight", q("dressed_kg", {}, now)), w("p4", "kpi", 3, "Loss rate", q("mortality_rate", {}, now)),
      w("p5", "chart", 8, "Birds slaughtered by month", q("slaughtered", { compare: "previous_year" }, now), "bar"),
      w("p6", "chart", 4, "Live birds by production type", q("live_birds", { grain: "none", groupBy: "production" }, now), "donut"),
      w("p7", "chart", 6, "Dressed weight by month", q("dressed_kg", {}, now), "area"),
      w("p8", "chart", 6, "Live birds by production type, monthly", q("live_birds", { groupBy: "production" }, now), "stacked"),
    ] } },
    { id: "population", title: "Flock Population", intro: "How many birds participating farms keep, where, and how losses track against the flock.", dashboard: { id: "t-population", name: "Flock population", widgets: [
      w("f1", "chart", 8, "Live birds, monthly average", q("live_birds", { compare: "previous_year" }, now), "area"),
      w("f2", "map", 4, "Live birds by parish", q("live_birds", { grain: "none", groupBy: "parish" }, now), "map"),
      w("f3", "chart", 6, "Losses by month", q("losses", {}, now), "bar"),
      w("f4", "chart", 6, "Loss rate by production type", q("mortality_rate", { groupBy: "production" }, now), "line"),
      w("f5", "chart", 12, "Live birds by parish and month", q("live_birds", { groupBy: "parish" }, now), "heatmap"),
    ] } },
    { id: "feed", title: "Feed and Inputs", intro: "Feed put out by participating farms, and the bird-weighted feed per bird per day.", dashboard: { id: "t-feed", name: "Feed and inputs", widgets: [
      w("e1", "kpi", 6, "Feed put out", q("feed_kg", {}, now)), w("e2", "kpi", 6, "Feed per bird per day", q("feed_per_bird", {}, now)),
      w("e3", "chart", 8, "Feed put out by month", q("feed_kg", { compare: "previous_year" }, now), "area"),
      w("e4", "chart", 4, "Feed by parish", q("feed_kg", { grain: "none", groupBy: "parish" }, now), "barh"),
      w("e5", "chart", 6, "Feed per bird per day by production type", q("feed_per_bird", { groupBy: "production" }, now), "line"),
      w("e6", "note", 6, "About feed figures", undefined, undefined, "Feed put out is feed issued to flocks, not feed eaten. Feed per bird per day is bird-weighted: all feed ÷ all bird-days on days with a feed record, never an average of farm averages."),
    ] } },
    { id: "slaughter", title: "Slaughter and Processing", intro: "Birds slaughtered and dressed weight recorded by participating farms.", dashboard: { id: "t-slaughter", name: "Slaughter and processing", widgets: [
      w("s1", "kpi", 6, "Birds slaughtered", q("slaughtered", {}, now)), w("s2", "kpi", 6, "Dressed weight", q("dressed_kg", {}, now)),
      w("s3", "chart", 8, "Birds slaughtered by quarter", q("slaughtered", { grain: "quarter", period: periodPreset("published_24m", now) }, now), "bar"),
      w("s4", "chart", 4, "Slaughter by parish", q("slaughtered", { grain: "none", groupBy: "parish" }, now), "barh"),
      w("s5", "chart", 12, "Dressed weight by month", q("dressed_kg", { compare: "previous_year" }, now), "line"),
    ] } },
    { id: "geography", title: "Farm Geography", intro: "Parish-level figures only. Farm locations are never shown.", dashboard: { id: "t-geography", name: "Farm geography", widgets: [
      w("g1", "map", 6, "Live birds by parish", q("live_birds", { grain: "none", groupBy: "parish" }, now), "map"),
      w("g2", "map", 6, "Feed put out by parish", q("feed_kg", { grain: "none", groupBy: "parish" }, now), "map"),
      w("g3", "chart", 6, "Losses by parish", q("losses", { grain: "none", groupBy: "parish" }, now), "barh"),
      w("g4", "chart", 6, "Birds slaughtered by parish", q("slaughtered", { grain: "none", groupBy: "parish" }, now), "barh"),
    ] } },
  ];
}

/** Builder starting points: the topics plus an empty canvas. */
export function templates(now = new Date()): Dashboard[] {
  return [{ id: null, name: "Blank dashboard", widgets: [] }, ...topics(now).map((t) => ({ ...t.dashboard, id: null, name: t.title }))];
}

/** The overview page as an editable dashboard ("Customise" on the overview). */
export function overviewDashboard(now = new Date()): Dashboard {
  return { id: null, name: "My overview", widgets: [
    w("o1", "kpi", 3, "Live birds", q("live_birds", {}, now)), w("o2", "kpi", 3, "Bird losses", q("losses", {}, now)),
    w("o3", "kpi", 3, "Feed put out", q("feed_kg", {}, now)), w("o4", "kpi", 3, "Birds slaughtered", q("slaughtered", {}, now)),
    w("o5", "chart", 8, "Live birds on participating farms", q("live_birds", { compare: "previous_year" }, now), "area"),
    w("o6", "map", 4, "Live birds by parish", q("live_birds", { grain: "none", groupBy: "parish" }, now), "map"),
    w("o7", "chart", 6, "Feed put out", q("feed_kg", {}, now), "bar"),
    w("o8", "chart", 6, "Feed per bird per day", q("feed_per_bird", { groupBy: "production" }, now), "line"),
  ] };
}
