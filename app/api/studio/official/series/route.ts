import { studioAccess, studioJson } from "@/lib/studio";
import { officialSeries } from "@/lib/official-stats";

export const runtime = "nodejs";

/** One official series, with where it came from and its licence. */
export async function GET(request: Request) {
  const access = await studioAccess(request);
  if (access.response) return access.response;
  const p = new URL(request.url).searchParams;
  const code = /^[A-Za-z0-9_.\-]{1,60}$/;
  const dataset = p.get("dataset") ?? "", seriesCode = p.get("series") ?? "", measure = p.get("measure") ?? "", refArea = p.get("area") ?? "BB";
  if (!code.test(dataset) || !code.test(seriesCode) || !code.test(measure) || !/^BB(-(0[1-9]|1[01]))?$/.test(refArea)) return studioJson({ error: "Choose a series." }, 400);
  return studioJson(await officialSeries({ dataset, seriesCode, measure, refArea }));
}
