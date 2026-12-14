// Renders results/*.json into the README between the RESULTS markers.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const read = (f: string) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);

function retrievalTable(r: any): string {
  if (!r) return "_Not run yet._";
  const names: Record<string, string> = { bm25: "Keyword (BM25)", dense: "Embeddings (bge-small)", hybrid: "Hybrid (RRF)" };
  const lines = [
    "| Search | Both pages in top 2 | Both in top 5 | Both in top 10 | Gold recall@5 | MRR |",
    "|---|---|---|---|---|---|",
  ];
  for (const [k, v] of Object.entries<any>(r.retrievers)) {
    lines.push(`| ${names[k] ?? k} | ${pct(v.both2)} | ${pct(v.both5)} | ${pct(v.both10)} | ${pct(v.recall5)} | ${v.mrr.toFixed(2)} |`);
  }
  const h = r.retrievers.hybrid?.byType ?? {};
  const types = Object.entries<any>(h)
    .map(([t, v]) => `${t} questions ${pct(v.both5)} (n=${v.n})`)
    .join(", ");
  lines.push("", `${r.questions} test questions, ${r.paragraphs.toLocaleString("en-US")} paragraphs. Hybrid, both pages in top 5, by type: ${types}.`);
  return lines.join("\n");
}

function answerTable(a: any): string {
  if (!a) return "_Running. Groq's free plan allows a limited number of requests a day, so the eval fills in over several days._";
  const names: Record<string, string> = { single: "One search", split: "Split question", agent: "Agent (up to 4 searches)" };
  const lines = [
    "| Method | Done | Exact match | F1 | Found both pages | Cited both pages | Model calls / q | Tokens / q | Median time |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  for (const [k, v] of Object.entries<any>(a.methods)) {
    if (!v.n) {
      lines.push(`| ${names[k] ?? k} | 0/${a.testQuestions} | | | | | | | |`);
      continue;
    }
    lines.push(
      `| ${names[k] ?? k} | ${v.n}/${a.testQuestions} | ${pct(v.em)} | ${pct(v.f1)} | ${pct(v.bothFound)} | ${pct(v.citedRecall)} | ${v.callsPerQ.toFixed(1)} | ${Math.round(v.tokensPerQ).toLocaleString("en-US")} | ${(v.p50Ms / 1000).toFixed(1)}s |`,
    );
  }
  lines.push("", `Model: \`${a.model}\` on Groq, hybrid search, k=5 per search.${a.complete ? "" : " Partial results: the eval is still running."}`);
  return lines.join("\n");
}

function replace(md: string, tag: string, body: string): string {
  const re = new RegExp(`(<!-- ${tag}:START -->)[\\s\\S]*?(<!-- ${tag}:END -->)`);
  return md.replace(re, `$1\n${body}\n$2`);
}

let md = readFileSync("README.md", "utf8");
md = replace(md, "RETRIEVAL", retrievalTable(read("results/retrieval.json")));
md = replace(md, "ANSWERS", answerTable(read("results/answers.json")));
writeFileSync("README.md", md);
console.log("README updated");
