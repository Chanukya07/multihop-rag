// Server-only: reads the eval output and recorded runs for the page.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { DATA_DIR, indexReady } from "./corpus";
import type { MethodName, Question, RunResult } from "./types";

export type Example = {
  id: string;
  question: string;
  answer: string;
  type: string;
  gold: string[];
  runs: Partial<Record<MethodName, RunResult>>;
};

function readJSON<T>(file: string): T | null {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : null;
}

function readRuns(m: MethodName): RunResult[] {
  const f = path.join(process.cwd(), "results", "runs", `${m}.jsonl`);
  if (!existsSync(f)) return [];
  return readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

export function getSiteData() {
  const questions = readJSON<Question[]>(path.join(DATA_DIR, "questions.json")) ?? [];
  const test = questions.filter((q) => q.split === "test");
  const runs: Record<MethodName, Map<string, RunResult>> = {
    single: new Map(readRuns("single").map((r) => [r.questionId, r])),
    split: new Map(readRuns("split").map((r) => [r.questionId, r])),
    agent: new Map(readRuns("agent").map((r) => [r.questionId, r])),
  };
  const complete = test.filter((q) => runs.single.has(q.id) && runs.split.has(q.id) && runs.agent.has(q.id));
  // Prefer questions with all three runs recorded, and mix both question types.
  const pool = complete.length >= 6 ? complete : test;
  const bridge = pool.filter((q) => q.type === "bridge").slice(0, 4);
  const comparison = pool.filter((q) => q.type !== "bridge").slice(0, 2);
  const examples: Example[] = [...bridge, ...comparison].map((q) => ({
    id: q.id,
    question: q.question,
    answer: q.answer,
    type: q.type,
    gold: q.gold,
    runs: { single: runs.single.get(q.id), split: runs.split.get(q.id), agent: runs.agent.get(q.id) },
  }));

  return {
    ready: indexReady(),
    meta: readJSON<{ paragraphs: number; model: string }>(path.join(DATA_DIR, "meta.json")),
    retrieval: readJSON<RetrievalResults>(path.join(process.cwd(), "results", "retrieval.json")),
    answers: readJSON<AnswerResults>(path.join(process.cwd(), "results", "answers.json")),
    examples,
  };
}

export type RetrievalRow = { n: number; both2: number; both5: number; both10: number; recall5: number; mrr: number };
export type RetrievalResults = {
  questions: number;
  paragraphs: number;
  retrievers: Record<string, RetrievalRow & { byType: Record<string, RetrievalRow> }>;
};
export type AnswerRow = {
  n: number;
  em: number;
  f1: number;
  bothFound: number;
  citedRecall: number;
  callsPerQ: number;
  tokensPerQ: number;
  p50Ms: number;
};
export type AnswerResults = {
  model: string;
  testQuestions: number;
  complete: boolean;
  methods: Record<MethodName, AnswerRow & { byType: Record<string, AnswerRow> }>;
};
export type SiteData = ReturnType<typeof getSiteData>;
