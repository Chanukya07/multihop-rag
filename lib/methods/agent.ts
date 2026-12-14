import { parseJSON } from "../llm";
import type { Hit } from "../types";
import { ANSWER_RULES, formatPassages, readAnswer, Recorder, type Ctx } from "./common";

export const MAX_SEARCHES = 4;

type Step = { thought?: string; action?: string; query?: string; answer?: string; sources?: string[] };

/**
 * Iterative agent: search with the question, read, then decide whether to search
 * again (for the "bridge" entity) or answer. Up to four searches.
 */
export async function runAgent(ctx: Ctx, questionId: string, question: string) {
  const rec = new Recorder(ctx, "agent", question);
  const log: { query: string; hits: Hit[] }[] = [];
  const seen = new Set<number>();

  const doSearch = async (query: string) => {
    const hits = await rec.search(log.length + 1, query);
    const fresh = hits.filter((h) => !seen.has(h.id));
    fresh.forEach((h) => seen.add(h.id));
    log.push({ query, hits: fresh });
  };

  await doSearch(question);

  let forceAnswer = false;
  while (true) {
    const last = forceAnswer || log.length >= MAX_SEARCHES;
    const history = log
      .map((s, i) => `Search ${i + 1}: "${s.query}"\n${s.hits.length ? formatPassages(s.hits) : "(no new passages)"}`)
      .join("\n\n");
    const instruction = last
      ? `No more searches. Answer now.\nReply with JSON only: {"thought": "...", "action": "answer", "answer": "...", "sources": ["exact passage titles"]}`
      : `If the passages answer the question, answer. Otherwise search again for the missing fact, usually the second article named in the passages. Don't repeat a query.\nReply with JSON only, one of:\n{"thought": "...", "action": "search", "query": "..."}\n{"thought": "...", "action": "answer", "answer": "...", "sources": ["exact passage titles"]}`;

    const reply = await rec.ask([
      {
        role: "system",
        content: `You answer multi-hop questions by searching a collection of Wikipedia paragraphs, one search at a time. ${ANSWER_RULES} Keep "thought" to one short sentence. The "action" field is required.`,
      },
      { role: "user", content: `Question: ${question}\n\n${history}\n\n${instruction}` },
    ]);

    const step = parseJSON<Step>(reply);
    if (step?.thought) rec.push({ type: "thought", text: step.thought });

    const query = step?.query?.trim();
    if (!last && step?.action === "search" && query && !log.some((s) => s.query.toLowerCase() === query.toLowerCase())) {
      await doSearch(query);
      continue;
    }
    if (!last && step?.action !== "answer") {
      // Unusable or repeated search: ask once more for a final answer.
      forceAnswer = true;
      continue;
    }
    const { answer, sources } = readAnswer(reply);
    return rec.finish(questionId, answer, sources);
  }
}
