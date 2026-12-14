import { indexReady, search } from "@/lib/corpus";
import { newUsage } from "@/lib/llm";
import { METHODS } from "@/lib/methods";
import type { MethodName, TraceEvent } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Best-effort limit per server instance, to protect the free Groq allowance.
const WINDOW_MS = 60 * 60 * 1000;
const PER_IP = Number(process.env.ASK_LIMIT_PER_HOUR ?? "12");
const hits = new Map<string, number[]>();

function allowed(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_IP) return false;
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

export async function POST(req: Request) {
  let body: { question?: unknown; method?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Send JSON with a question and a method." }, { status: 400 });
  }
  const question = typeof body.question === "string" ? body.question.trim() : "";
  const method = body.method as MethodName;
  if (!question || question.length > 300) {
    return Response.json({ error: "Ask a question of 300 characters or fewer." }, { status: 400 });
  }
  if (typeof method !== "string" || !Object.hasOwn(METHODS, method)) {
    return Response.json({ error: "Pick one search, split question or agent." }, { status: 400 });
  }
  if (!indexReady()) return Response.json({ error: "The search index is still being built. Try again in a few minutes." }, { status: 503 });
  if (!process.env.GROQ_API_KEY) {
    return Response.json({ error: "Live answers are off because no Groq key is set. Recorded runs still work." }, { status: 503 });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (!allowed(ip)) {
    return Response.json({ error: "You've reached this hour's limit for live questions. Recorded runs still work." }, { status: 429 });
  }

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: TraceEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        await METHODS[method]({ search: (q, k) => search(q, k, "hybrid"), llm: { usage: newUsage() }, emit: send }, "live", question);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        send({
          type: "error",
          message: msg.includes("rate limit")
            ? "Groq's free limit is used up for now. Recorded runs still work."
            : "The model request failed. Try again in a minute.",
        });
        console.error(e);
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
