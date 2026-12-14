import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { BM25 } from "./bm25";
import { EMBED_DIM, embedQuery, passageText } from "./embed";
import type { Hit, Paragraph, Question, Retriever } from "./types";

export const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");

export type Index = {
  paragraphs: Paragraph[];
  texts: string[];
  vectors: Float32Array;
  bm25: BM25;
  byTitle: Map<string, Paragraph>;
};

let cached: Index | null = null;

export function indexReady(): boolean {
  return existsSync(path.join(DATA_DIR, "corpus.json")) && existsSync(path.join(DATA_DIR, "embeddings.bin"));
}

export function loadIndex(): Index {
  if (cached) return cached;
  const paragraphs: Paragraph[] = JSON.parse(readFileSync(path.join(DATA_DIR, "corpus.json"), "utf8"));
  const buf = readFileSync(path.join(DATA_DIR, "embeddings.bin"));
  const vectors = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  if (vectors.length !== paragraphs.length * EMBED_DIM) {
    throw new Error(`embeddings.bin has ${vectors.length / EMBED_DIM} rows but corpus has ${paragraphs.length}`);
  }
  const texts = paragraphs.map((p) => passageText(p.title, p.sentences));
  cached = {
    paragraphs,
    texts,
    vectors,
    bm25: new BM25(texts),
    byTitle: new Map(paragraphs.map((p) => [p.title, p])),
  };
  return cached;
}

export function loadQuestions(): Question[] {
  return JSON.parse(readFileSync(path.join(DATA_DIR, "questions.json"), "utf8"));
}

function topK(scores: ArrayLike<number>, k: number): number[] {
  const idx = Array.from({ length: scores.length }, (_, i) => i);
  idx.sort((a, b) => scores[b] - scores[a]);
  return idx.slice(0, k);
}

function denseScores(ix: Index, q: Float32Array): Float64Array {
  const n = ix.paragraphs.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const o = i * EMBED_DIM;
    for (let d = 0; d < EMBED_DIM; d++) s += ix.vectors[o + d] * q[d];
    out[i] = s;
  }
  return out;
}

/** Reciprocal rank fusion of dense and BM25 rankings. */
function rrf(lists: number[][], k = 60): Map<number, number> {
  const out = new Map<number, number>();
  for (const list of lists) list.forEach((id, rank) => out.set(id, (out.get(id) ?? 0) + 1 / (k + rank + 1)));
  return out;
}

export async function search(query: string, k = 5, retriever: Retriever = "hybrid", queryVec?: Float32Array): Promise<Hit[]> {
  const ix = loadIndex();
  let ids: number[];
  let score: (id: number) => number;

  if (retriever === "bm25") {
    const s = ix.bm25.scores(query);
    ids = topK(s, k);
    score = (id) => s[id];
  } else {
    const qv = queryVec ?? (await embedQuery(query));
    const d = denseScores(ix, qv);
    if (retriever === "dense") {
      ids = topK(d, k);
      score = (id) => d[id];
    } else {
      const fused = rrf([topK(d, 50), topK(ix.bm25.scores(query), 50)]);
      ids = [...fused.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([id]) => id);
      score = (id) => fused.get(id) ?? 0;
    }
  }

  return ids.map((id) => ({
    id,
    title: ix.paragraphs[id].title,
    text: ix.texts[id],
    score: score(id),
  }));
}
