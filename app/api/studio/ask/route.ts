import { studioAccess, studioAsk, studioJson } from "@/lib/studio";

export const runtime = "nodejs";

/** A question in words → a checked query. Built-in matching always; AI only when switched on (STUDIO_AI=on). */
export async function POST(request: Request) {
  const access = await studioAccess(request);
  if (access.response) return access.response;
  const body = await request.json().catch(() => null) as { question?: unknown } | null;
  const question = typeof body?.question === "string" ? body.question : "";
  if (!question.trim()) return studioJson({ error: "Type a question." }, 400);
  return studioJson(await studioAsk(question));
}
