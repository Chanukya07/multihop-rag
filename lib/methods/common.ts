import { chat, parseJSON, type LLMOptions, type LLMUsage, type Msg } from "../llm";
import type { Hit, MethodName, RunResult, TraceEvent } from "../types";

export type Ctx = {
  search: (query: string, k: number) => Promise<Hit[]>;
  llm: LLMOptions & { usage: LLMUsage };
  emit?: (e: TraceEvent) => void;
};

export const K = 5;
const SNIPPET = 600;

export const ANSWER_RULES = `Answer with the shortest phrase that answers the question: a name, date, number or short title, or "yes" or "no" for a yes-or-no question. Never write a sentence. If the passages don't settle it, give your best guess.`;

export function formatPassages(hits: Hit[]): string {
  return hits.map((h) => `[${h.title}]\n${h.text.length > SNIPPET ? h.text.slice(0, SNIPPET) + "…" : h.text}`).join("\n\n");
}

export function snippet(h: Hit): { id: number; title: string; snippet: string } {
  const body = h.text.slice(h.title.length + 2);
  return { id: h.id, title: h.title, snippet: body.length > 220 ? body.slice(0, 220) + "…" : body };
}

export class Recorder {
  events: TraceEvent[] = [];
  retrieved: string[] = [];
  private t0 = Date.now();
  constructor(private ctx: Ctx, private method: MethodName, private question: string) {
    this.push({ type: "start", method, question });
  }
  push(e: TraceEvent) {
    this.events.push(e);
    this.ctx.emit?.(e);
  }
  async search(step: number, query: string): Promise<Hit[]> {
    const hits = await this.ctx.search(query, K);
    for (const h of hits) if (!this.retrieved.includes(h.title)) this.retrieved.push(h.title);
    this.push({ type: "search", step, query, hits: hits.map(snippet) });
    return hits;
  }
  async ask(messages: Msg[]): Promise<string> {
    return chat(messages, this.ctx.llm);
  }
  finish(questionId: string, answer: string, sources: string[]): RunResult {
    const ms = Date.now() - this.t0;
    this.push({ type: "answer", answer, sources });
    this.push({ type: "stats", calls: this.ctx.llm.usage.calls, tokens: this.ctx.llm.usage.tokens, ms });
    return {
      method: this.method,
      questionId,
      question: this.question,
      answer,
      sources,
      retrievedTitles: this.retrieved,
      calls: this.ctx.llm.usage.calls,
      tokens: this.ctx.llm.usage.tokens,
      ms,
      events: this.events,
    };
  }
}

export function readAnswer(reply: string): { answer: string; sources: string[] } {
  const j = parseJSON<{ answer?: unknown; sources?: unknown }>(reply);
  const answer = typeof j?.answer === "string" ? j.answer.trim() : reply.trim().split("\n")[0].slice(0, 120);
  const sources = Array.isArray(j?.sources) ? j!.sources.filter((s): s is string => typeof s === "string") : [];
  return { answer, sources };
}

export const ANSWER_FORMAT = `Reply with JSON only: {"answer": "...", "sources": ["exact titles of the passages you used"]}`;
