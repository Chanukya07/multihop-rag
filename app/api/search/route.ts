import { indexReady, search } from "@/lib/corpus";
import type { Retriever } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

/** Search only, no model call: GET /api/search?q=...&k=5&retriever=hybrid */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const k = Math.min(20, Math.max(1, Number(url.searchParams.get("k") ?? "5") || 5));
  const r = url.searchParams.get("retriever") ?? "hybrid";
  if (!q || q.length > 300) return Response.json({ error: "Add a query of 300 characters or fewer as ?q=" }, { status: 400 });
  if (!["hybrid", "dense", "bm25"].includes(r)) return Response.json({ error: "retriever is hybrid, dense or bm25" }, { status: 400 });
  if (!indexReady()) return Response.json({ error: "The search index is still being built." }, { status: 503 });
  const t0 = Date.now();
  const hits = await search(q, k, r as Retriever);
  return Response.json({
    query: q,
    retriever: r,
    ms: Date.now() - t0,
    hits: hits.map((h) => ({ title: h.title, score: Number(h.score.toFixed(4)), text: h.text.slice(0, 280) })),
  });
}
