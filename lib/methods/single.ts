import { ANSWER_FORMAT, ANSWER_RULES, formatPassages, readAnswer, Recorder, type Ctx } from "./common";

/** Baseline: search once with the question, then answer. One model call. */
export async function runSingle(ctx: Ctx, questionId: string, question: string) {
  const rec = new Recorder(ctx, "single", question);
  const hits = await rec.search(1, question);
  const reply = await rec.ask([
    { role: "system", content: `You answer questions using Wikipedia passages. ${ANSWER_RULES}` },
    { role: "user", content: `Passages:\n\n${formatPassages(hits)}\n\nQuestion: ${question}\n\n${ANSWER_FORMAT}` },
  ]);
  const { answer, sources } = readAnswer(reply);
  return rec.finish(questionId, answer, sources);
}
