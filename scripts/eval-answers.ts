// Answer eval: runs each method on the 100 test questions with Groq.
//
// Groq's free plan allows a limited number of requests a day, so this script is
// built to be run once a day until it finishes:
//  - every model reply is cached in eval/cache, so a rerun never pays twice;
//  - finished runs go to results/runs/<method>.jsonl and are skipped next time;
//  - it stops cleanly when MAX_LIVE_CALLS is reached or Groq says the day's limit is spent.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadQuestions, search } from "../lib/corpus";
import { BudgetError, DEFAULT_MODEL, newUsage, RateLimitError } from "../lib/llm";
import { METHODS } from "../lib/methods";
import { bothFound, exactMatch, f1, goldRecall, mean, percentile } from "../lib/metrics";
import type { MethodName, Question, RunResult } from "../lib/types";

const ORDER: MethodName[] = ["single", "split", "agent"];
const CACHE = path.join("eval", "cache");
const RUNS = path.join("results", "runs");
const maxLive = Number(process.env.MAX_LIVE_CALLS ?? "90");
const onlyMethods = (process.env.METHODS?.split(",") as MethodName[] | undefined) ?? ORDER;

function readRuns(m: MethodName): RunResult[] {
  const f = path.join(RUNS, `${m}.jsonl`);
  if (!existsSync(f)) return [];
  return readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

function summarize(runs: RunResult[], qs: Map<string, Question>) {
  const rows = runs.map((r) => {
    const q = qs.get(r.questionId)!;
    return {
      type: q.type,
      em: exactMatch(r.answer, q.answer),
      f1: f1(r.answer, q.answer),
      found: bothFound(r.retrievedTitles, q.gold),
      cited: goldRecall(r.sources, q.gold),
      calls: r.calls,
      tokens: r.tokens,
      ms: r.ms,
    };
  });
  const agg = (rs: typeof rows) => ({
    n: rs.length,
    em: mean(rs.map((r) => r.em)),
    f1: mean(rs.map((r) => r.f1)),
    bothFound: mean(rs.map((r) => r.found)),
    citedRecall: mean(rs.map((r) => r.cited)),
    callsPerQ: mean(rs.map((r) => r.calls)),
    tokensPerQ: mean(rs.map((r) => r.tokens)),
    p50Ms: percentile(rs.map((r) => r.ms), 50),
  });
  const types = [...new Set(rows.map((r) => r.type))];
  return { ...agg(rows), byType: Object.fromEntries(types.map((t) => [t, agg(rows.filter((r) => r.type === t))])) };
}

async function main() {
  mkdirSync(RUNS, { recursive: true });
  const all = loadQuestions();
  const test = all.filter((q) => q.split === "test");
  const qs = new Map(all.map((q) => [q.id, q]));
  const usage = newUsage();
  let stopped: string | null = null;

  outer: for (const m of ORDER.filter((x) => onlyMethods.includes(x))) {
    const done = new Set(readRuns(m).map((r) => r.questionId));
    for (const q of test) {
      if (done.has(q.id)) continue;
      const perQ = { ...newUsage() };
      const before = usage.liveCalls;
      try {
        const res = await METHODS[m](
          {
            search: (query, k) => search(query, k, "hybrid"),
            llm: { cacheDir: CACHE, usage: perQ, maxLiveCalls: maxLive - before },
          },
          q.id,
          q.question,
        );
        appendFileSync(path.join(RUNS, `${m}.jsonl`), JSON.stringify(res) + "\n");
      } catch (e) {
        usage.liveCalls += perQ.liveCalls;
        if (e instanceof BudgetError || e instanceof RateLimitError) {
          stopped = e.message;
          break outer;
        }
        throw e;
      }
      usage.liveCalls += perQ.liveCalls;
      usage.calls += perQ.calls;
      console.log(`${m} ${q.id} done (${usage.liveCalls} live requests so far)`);
    }
  }

  const summary = {
    model: DEFAULT_MODEL,
    retriever: "hybrid",
    testQuestions: test.length,
    complete: ORDER.every((m) => readRuns(m).length >= test.length),
    methods: Object.fromEntries(ORDER.map((m) => [m, summarize(readRuns(m), qs)])),
  };
  writeFileSync(path.join("results", "answers.json"), JSON.stringify(summary, null, 2) + "\n");
  console.log(`${usage.liveCalls} live requests this run.${stopped ? ` Stopped: ${stopped}` : ""}`);
  for (const m of ORDER) console.log(m, readRuns(m).length, "/", test.length);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
