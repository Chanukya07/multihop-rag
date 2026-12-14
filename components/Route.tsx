"use client";

import { exactMatch, f1 } from "@/lib/metrics";
import type { MethodName, TraceEvent } from "@/lib/types";

export type RunState = {
  status: "idle" | "running" | "done" | "error";
  events: TraceEvent[];
  error?: string;
  recorded?: boolean;
};

type Props = {
  method: MethodName;
  label: string;
  run: RunState;
  gold: string[];
  expected?: string;
  compact?: boolean;
};

export function Route({ label, run, gold, expected, compact }: Props) {
  const answer = run.events.find((e) => e.type === "answer") as Extract<TraceEvent, { type: "answer" }> | undefined;
  const stats = run.events.find((e) => e.type === "stats") as Extract<TraceEvent, { type: "stats" }> | undefined;
  const cited = new Set(answer?.sources ?? []);
  const found = new Set(
    run.events.flatMap((e) => (e.type === "search" ? e.hits.map((h) => h.title) : [])),
  );
  const goldFound = gold.filter((g) => found.has(g)).length;
  const lastSearch = [...run.events].reverse().find((e) => e.type === "search") as Extract<TraceEvent, { type: "search" }> | undefined;

  let verdict: { tone: "right" | "close" | "wrong"; text: string } | null = null;
  if (answer && expected) {
    if (exactMatch(answer.answer, expected)) verdict = { tone: "right", text: "Matches HotpotQA" };
    else if (f1(answer.answer, expected) >= 0.5) verdict = { tone: "close", text: `Close. HotpotQA says “${expected}”` };
    else verdict = { tone: "wrong", text: `HotpotQA says “${expected}”` };
  }

  return (
    <article className={`route${compact ? " compact" : ""}`}>
      <header className="route-head">
        <h3>{label}</h3>
        {run.recorded && <span className="tag">Recorded run</span>}
      </header>

      <ol className="line">
        {run.events.map((e, i) => {
          if (e.type === "search") {
            const hop = e.step === 1 ? 1 : 2;
            return (
              <li key={i} className={`stop search hop-${hop}`}>
                <span className="dot" aria-hidden="true" />
                <p className="stop-label">
                  Search {e.step}
                  <q>{e.query}</q>
                </p>
                <ul className="hits">
                  {e.hits.map((h) => {
                    const isGold = gold.includes(h.title);
                    const isCited = cited.has(h.title);
                    return (
                      <li key={h.id} className={`hit${isGold ? " gold" : ""}`}>
                        <span className="hit-title">
                          {h.title}
                          {isGold && <span className="badge needed">Needed page</span>}
                          {isCited && <span className="badge cited">Cited</span>}
                        </span>
                        {!compact && <span className="hit-text">{h.snippet}</span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          }
          if (e.type === "thought") {
            return (
              <li key={i} className="stop thought">
                <span className="dot" aria-hidden="true" />
                <p>{e.text}</p>
              </li>
            );
          }
          if (e.type === "answer") {
            return (
              <li key={i} className="stop answer">
                <span className="dot" aria-hidden="true" />
                <p className="stop-label">Answer</p>
                <p className="answer-text">{e.answer || "No answer"}</p>
                {verdict && <p className={`verdict ${verdict.tone}`}>{verdict.text}</p>}
              </li>
            );
          }
          return null;
        })}

        {run.status === "running" && !answer && (
          <li className={`stop pending hop-${lastSearch && lastSearch.step > 1 ? 2 : 1}`}>
            <span className="dot" aria-hidden="true" />
            <p>{lastSearch ? "Reading the passages" : "Searching"}</p>
          </li>
        )}
      </ol>

      {run.status === "error" && <p className="route-error" role="alert">{run.error}</p>}

      {stats && (
        <dl className="stats">
          {gold.length > 0 && (
            <div>
              <dt>Needed pages found</dt>
              <dd>
                {goldFound} of {gold.length}
              </dd>
            </div>
          )}
          <div>
            <dt>Model calls</dt>
            <dd>{stats.calls}</dd>
          </div>
          <div>
            <dt>Tokens</dt>
            <dd>{stats.tokens.toLocaleString("en-US")}</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd>{(stats.ms / 1000).toFixed(1)}s</dd>
          </div>
        </dl>
      )}
    </article>
  );
}
