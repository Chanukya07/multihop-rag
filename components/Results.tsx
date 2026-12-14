import type { AnswerResults, RetrievalResults } from "@/lib/site-data";

const pct = (x: number) => `${Math.round(x * 100)}%`;

function Bar({ value, tone = "hop-1" }: { value: number; tone?: "hop-1" | "hop-2" | "ink" }) {
  return (
    <span className="bar">
      <span className={`bar-fill ${tone}`} style={{ width: `${Math.max(2, value * 100)}%` }} />
      <span className="bar-num">{pct(value)}</span>
    </span>
  );
}

function bridgeNote(r: RetrievalResults): string {
  const b = r.retrievers.hybrid?.byType?.bridge;
  const c = r.retrievers.hybrid?.byType?.comparison;
  if (!b || !c) return "";
  if (b.both5 < c.both5) {
    return ` Bridge questions are the hard case: ${pct(b.both5)} have both pages in the top 5, against ${pct(c.both5)} of comparison questions. Their second page is named only inside the first, which is what the agent's second search is for.`;
  }
  return ` With fused search, ${pct(b.both5)} of bridge questions and ${pct(c.both5)} of comparison questions have both pages in the top 5.`;
}

const ANSWER_NAMES = { agent: "Agent", split: "Split question", single: "One search" } as const;
const SEARCH_NAMES: Record<string, string> = { bm25: "Keywords (BM25)", dense: "Embeddings", hybrid: "Both, fused" };

export function Results({ retrieval, answers }: { retrieval: RetrievalResults | null; answers: AnswerResults | null }) {
  const done = answers ? Object.values(answers.methods).reduce((a, m) => a + m.n, 0) : 0;
  const total = answers ? answers.testQuestions * 3 : 300;

  return (
    <section className="results" id="results" aria-labelledby="results-title">
      <h2 id="results-title">Results on 100 HotpotQA test questions</h2>

      <div className="result-block">
        <h3>Answers</h3>
        {answers && done > 0 ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Method</th>
                    <th scope="col">Exact match</th>
                    <th scope="col">F1</th>
                    <th scope="col">Found both pages</th>
                    <th scope="col">Calls per question</th>
                    <th scope="col">Median time</th>
                  </tr>
                </thead>
                <tbody>
                  {(["agent", "split", "single"] as const).map((m) => {
                    const r = answers.methods[m];
                    return (
                      <tr key={m}>
                        <th scope="row">
                          {ANSWER_NAMES[m]}
                          <span className="row-note">{r.n} of {answers.testQuestions} run</span>
                        </th>
                        <td>{r.n ? <Bar value={r.em} tone="ink" /> : "–"}</td>
                        <td>{r.n ? <Bar value={r.f1} tone="ink" /> : "–"}</td>
                        <td>{r.n ? <Bar value={r.bothFound} tone={m === "agent" ? "hop-2" : "hop-1"} /> : "–"}</td>
                        <td className="num">{r.n ? r.callsPerQ.toFixed(1) : "–"}</td>
                        <td className="num">{r.n ? `${(r.p50Ms / 1000).toFixed(1)}s` : "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="caption">
              {answers.complete
                ? `All ${total} runs done with ${answers.model} on Groq.`
                : `${done} of ${total} runs done so far with ${answers.model} on Groq. The free plan allows a limited number of requests a day, so the eval adds more each day.`}
            </p>
          </>
        ) : (
          <p className="empty">
            The answer eval runs once a day on Groq&rsquo;s free plan and fills this table over about a week. The search results below
            need no model calls, so they&rsquo;re already in.
          </p>
        )}
      </div>

      <div className="result-block">
        <h3>One search with the raw question</h3>
        {retrieval ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Search</th>
                    <th scope="col">Both pages in top 2</th>
                    <th scope="col">Both in top 5</th>
                    <th scope="col">Both in top 10</th>
                    <th scope="col">MRR</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(retrieval.retrievers).map(([k, r]) => (
                    <tr key={k}>
                      <th scope="row">{SEARCH_NAMES[k] ?? k}</th>
                      <td>
                        <Bar value={r.both2} />
                      </td>
                      <td>
                        <Bar value={r.both5} />
                      </td>
                      <td>
                        <Bar value={r.both10} />
                      </td>
                      <td className="num">{r.mrr.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="caption">
              How often a single search finds both pages a question needs, out of {retrieval.paragraphs.toLocaleString("en-US")} paragraphs.
              {bridgeNote(retrieval)}
            </p>
          </>
        ) : (
          <p className="empty">The search eval runs as soon as the index is built.</p>
        )}
      </div>
    </section>
  );
}
