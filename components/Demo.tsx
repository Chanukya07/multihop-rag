"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Example } from "@/lib/site-data";
import type { MethodName, TraceEvent } from "@/lib/types";
import { Route, type RunState } from "./Route";

const METHODS: { id: MethodName; label: string; note: string }[] = [
  { id: "agent", label: "Agent", note: "Searches, reads, searches again. Up to 4 searches." },
  { id: "split", label: "Split question", note: "Writes two searches up front, then answers." },
  { id: "single", label: "One search", note: "Searches once with the question, then answers." },
];

type Mode = MethodName | "compare";

const empty = (): Record<MethodName, RunState> => ({
  agent: { status: "idle", events: [] },
  split: { status: "idle", events: [] },
  single: { status: "idle", events: [] },
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Demo({ examples, ready }: { examples: Example[]; ready: boolean }) {
  const [question, setQuestion] = useState(examples[0]?.question ?? "");
  const [exampleId, setExampleId] = useState<string | null>(examples[0]?.id ?? null);
  const [mode, setMode] = useState<Mode>("agent");
  const [runs, setRuns] = useState(empty);
  const [busy, setBusy] = useState(false);
  const runId = useRef(0);
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  const example = examples.find((e) => e.id === exampleId) ?? null;
  const active: MethodName[] = mode === "compare" ? ["agent", "split", "single"] : [mode];
  const recorded = example !== null && active.every((m) => example.runs[m]);

  const update = (m: MethodName, fn: (r: RunState) => RunState) => setRuns((prev) => ({ ...prev, [m]: fn(prev[m]) }));

  const replay = useCallback(async (m: MethodName, events: TraceEvent[], id: number) => {
    update(m, () => ({ status: "running", events: [], recorded: true }));
    for (const e of events) {
      if (runId.current !== id) return;
      if (!reduceMotion.current) await sleep(e.type === "search" ? 650 : e.type === "thought" ? 450 : 250);
      update(m, (r) => ({ ...r, events: [...r.events, e] }));
    }
    update(m, (r) => ({ ...r, status: "done" }));
  }, []);

  const live = useCallback(async (m: MethodName, q: string, id: number) => {
    update(m, () => ({ status: "running", events: [] }));
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q, method: m }),
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        update(m, () => ({ status: "error", events: [], error: j.error ?? "The request failed. Try again in a minute." }));
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (runId.current !== id) return;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line) as TraceEvent;
          update(m, (r) =>
            e.type === "error" ? { ...r, status: "error", error: e.message } : { ...r, events: [...r.events, e] },
          );
        }
      }
      update(m, (r) => (r.status === "error" ? r : { ...r, status: "done" }));
    } catch {
      update(m, () => ({ status: "error", events: [], error: "Couldn't reach the server. Check your connection and try again." }));
    }
  }, []);

  async function run() {
    const q = question.trim();
    if (!q || busy) return;
    const id = ++runId.current;
    setRuns(empty());
    setBusy(true);
    if (recorded && example) {
      await Promise.all(active.map((m) => replay(m, example.runs[m]!.events, id)));
    } else {
      // One at a time, to stay inside Groq's per-minute limit.
      for (const m of active) {
        if (runId.current !== id) break;
        await live(m, q, id);
      }
    }
    if (runId.current === id) setBusy(false);
  }

  function choose(e: Example) {
    runId.current++;
    setBusy(false);
    setExampleId(e.id);
    setQuestion(e.question);
    setRuns(empty());
  }

  const anyStarted = active.some((m) => runs[m].status !== "idle");

  return (
    <section className="demo" aria-label="Ask a question">
      <form
        className="ask"
        onSubmit={(ev) => {
          ev.preventDefault();
          run();
        }}
      >
        <label htmlFor="q" className="visually-hidden">
          Your question
        </label>
        <textarea
          id="q"
          value={question}
          rows={2}
          maxLength={300}
          placeholder="Ask something that needs two facts, like who directed a film and where they were born."
          onChange={(ev) => {
            setQuestion(ev.target.value);
            if (example && ev.target.value !== example.question) setExampleId(null);
          }}
          onKeyDown={(ev) => {
            if (ev.key === "Enter" && !ev.shiftKey) {
              ev.preventDefault();
              run();
            }
          }}
        />

        <div className="controls">
          <div className="methods" role="radiogroup" aria-label="Method">
            {METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={mode === m.id}
                className={mode === m.id ? "on" : ""}
                onClick={() => setMode(m.id)}
                title={m.note}
              >
                {m.label}
              </button>
            ))}
            <button
              type="button"
              role="radio"
              aria-checked={mode === "compare"}
              className={mode === "compare" ? "on" : ""}
              onClick={() => setMode("compare")}
            >
              Compare all three
            </button>
          </div>
          <button type="submit" className="go" disabled={!question.trim() || busy || (!ready && !recorded)}>
            {busy ? "Working" : recorded ? "Replay recorded run" : "Ask"}
          </button>
        </div>
        <p className="method-note">
          {mode === "compare"
            ? "Runs all three methods on the same question, side by side."
            : METHODS.find((m) => m.id === mode)!.note}
          {!recorded && ready ? " Live answers use a free model allowance, so they're limited per hour." : ""}
        </p>
      </form>

      {examples.length > 0 && (
        <div className="examples">
          <h2>HotpotQA test questions</h2>
          <ul>
            {examples.map((e) => (
              <li key={e.id}>
                <button type="button" className={e.id === exampleId ? "on" : ""} onClick={() => choose(e)} aria-pressed={e.id === exampleId}>
                  <span className="ex-q">{e.question}</span>
                  <span className="ex-type">{e.type === "bridge" ? "Bridge: find A, then B" : "Comparison: A versus B"}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!ready && examples.length === 0 && (
        <p className="notice">The search index is being built from HotpotQA. Questions open up as soon as it&rsquo;s ready.</p>
      )}

      {anyStarted && (
        <div className={mode === "compare" ? "routes compare" : "routes"} aria-live="polite">
          {active.map((m) => (
            <Route
              key={m}
              method={m}
              label={METHODS.find((x) => x.id === m)!.label}
              run={runs[m]}
              gold={example?.gold ?? []}
              expected={example?.answer}
              compact={mode === "compare"}
            />
          ))}
        </div>
      )}
    </section>
  );
}
