// Search-only eval: how often a single search with the raw question finds the gold pages.
// Needs no model calls, so it runs in minutes.
import { mkdirSync, writeFileSync } from "node:fs";
import { loadIndex, loadQuestions, search } from "../lib/corpus";
import { embedQuery } from "../lib/embed";
import { bothFound, goldRecall, mean, reciprocalRank } from "../lib/metrics";
import type { Retriever } from "../lib/types";

const RETRIEVERS: Retriever[] = ["bm25", "dense", "hybrid"];

type Row = { both2: number; both5: number; both10: number; recall5: number; mrr: number };

function summarize(rows: Row[]) {
  return {
    n: rows.length,
    both2: mean(rows.map((r) => r.both2)),
    both5: mean(rows.map((r) => r.both5)),
    both10: mean(rows.map((r) => r.both10)),
    recall5: mean(rows.map((r) => r.recall5)),
    mrr: mean(rows.map((r) => r.mrr)),
  };
}

async function main() {
  const ix = loadIndex();
  const test = loadQuestions().filter((q) => q.split === "test");
  const per: Record<string, { all: Row[]; byType: Record<string, Row[]> }> = {};
  const embedMs: number[] = [];

  for (const q of test) {
    const t0 = Date.now();
    const qv = await embedQuery(q.question);
    embedMs.push(Date.now() - t0);
    for (const r of RETRIEVERS) {
      const titles = (await search(q.question, 10, r, qv)).map((h) => h.title);
      const row: Row = {
        both2: bothFound(titles.slice(0, 2), q.gold),
        both5: bothFound(titles.slice(0, 5), q.gold),
        both10: bothFound(titles, q.gold),
        recall5: goldRecall(titles.slice(0, 5), q.gold),
        mrr: reciprocalRank(titles, q.gold),
      };
      per[r] ??= { all: [], byType: {} };
      per[r].all.push(row);
      (per[r].byType[q.type] ??= []).push(row);
    }
  }

  const out = {
    questions: test.length,
    paragraphs: ix.paragraphs.length,
    query: "the question text, unchanged",
    medianEmbedMs: embedMs.sort((a, b) => a - b)[Math.floor(embedMs.length / 2)],
    retrievers: Object.fromEntries(
      RETRIEVERS.map((r) => [
        r,
        {
          ...summarize(per[r].all),
          byType: Object.fromEntries(Object.entries(per[r].byType).map(([t, rows]) => [t, summarize(rows)])),
        },
      ]),
    ),
  };
  mkdirSync("results", { recursive: true });
  writeFileSync("results/retrieval.json", JSON.stringify(out, null, 2) + "\n");
  console.table(Object.fromEntries(RETRIEVERS.map((r) => [r, summarize(per[r].all)])));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
