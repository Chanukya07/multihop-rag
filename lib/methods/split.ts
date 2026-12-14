import { parseJSON } from "../llm";
import type { Hit } from "../types";
import { ANSWER_FORMAT, ANSWER_RULES, formatPassages, readAnswer, Recorder, type Ctx } from "./common";

/** Query rewriting: plan two searches up front, run both, then answer. Two model calls. */
export async function runSplit(ctx: Ctx, questionId: string, question: string) {
  const rec = new Recorder(ctx, "split", question);
  const plan = await rec.ask([
    {
      role: "system",
      content:
        "You plan searches over a collection of Wikipedia paragraphs. Questions usually need facts from two different articles.",
    },
    {
      role: "user",
      content: `Question: ${question}\n\nWrite two search queries that together find the facts needed. Each query should target one article. If the second article depends on something the first reveals, guess the most likely name.\n\nReply with JSON only: {"queries": ["...", "..."]}`,
    },
  ]);
  const parsed = parseJSON<{ queries?: unknown }>(plan);
  let queries = Array.isArray(parsed?.queries)
    ? parsed!.queries.filter((q): q is string => typeof q === "string" && q.trim().length > 0).slice(0, 2)
    : [];
  if (queries.length === 0) queries = [question];
  rec.push({ type: "thought", text: `Split into ${queries.length} searches.` });

  const seen = new Set<number>();
  const pool: Hit[] = [];
  for (const [i, q] of queries.entries()) {
    for (const h of await rec.search(i + 1, q)) {
      if (!seen.has(h.id)) {
        seen.add(h.id);
        pool.push(h);
      }
    }
  }

  const reply = await rec.ask([
    { role: "system", content: `You answer questions using Wikipedia passages. ${ANSWER_RULES}` },
    { role: "user", content: `Passages:\n\n${formatPassages(pool)}\n\nQuestion: ${question}\n\n${ANSWER_FORMAT}` },
  ]);
  const { answer, sources } = readAnswer(reply);
  return rec.finish(questionId, answer, sources);
}
