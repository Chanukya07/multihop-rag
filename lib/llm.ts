import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export type Msg = { role: "system" | "user" | "assistant"; content: string };

export const DEFAULT_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

export class RateLimitError extends Error {
  constructor(public retryAfterSec: number, message: string) {
    super(message);
  }
}

export class BudgetError extends Error {}

export type LLMUsage = { calls: number; liveCalls: number; tokens: number };

export type LLMOptions = {
  model?: string;
  /** Folder for a response cache, so reruns cost no requests. Used by the eval. */
  cacheDir?: string;
  /** Stop before making more than this many live requests. */
  maxLiveCalls?: number;
  usage?: LLMUsage;
};

export function newUsage(): LLMUsage {
  return { calls: 0, liveCalls: 0, tokens: 0 };
}

type Cached = { content: string; tokens: number; model: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function chat(messages: Msg[], opts: LLMOptions = {}): Promise<string> {
  const model = opts.model ?? DEFAULT_MODEL;
  const usage = opts.usage ?? newUsage();
  const key = createHash("sha256").update(JSON.stringify({ model, messages })).digest("hex");
  const file = opts.cacheDir ? path.join(opts.cacheDir, key.slice(0, 2), `${key}.json`) : null;

  if (file && existsSync(file)) {
    const hit: Cached = JSON.parse(readFileSync(file, "utf8"));
    usage.calls++;
    usage.tokens += hit.tokens;
    return hit.content;
  }

  if (process.env.LLM_MOCK === "1") {
    const content = mockReply(messages);
    usage.calls++;
    return content;
  }

  if (opts.maxLiveCalls !== undefined && usage.liveCalls >= opts.maxLiveCalls) {
    throw new BudgetError(`Live request budget of ${opts.maxLiveCalls} used up`);
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not set");

  for (let attempt = 0; ; attempt++) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0,
        max_completion_tokens: 1024,
        ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      }),
    });

    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after") ?? "20");
      const body = await res.text();
      // A long wait means the daily allowance is spent; give up for today.
      if (ra > 120 || attempt >= 4) throw new RateLimitError(ra, `Groq rate limit: ${body.slice(0, 200)}`);
      await sleep((ra + 1) * 1000);
      continue;
    }
    if (!res.ok) {
      const body = await res.text();
      if (res.status >= 500 && attempt < 3) {
        await sleep(3000 * (attempt + 1));
        continue;
      }
      throw new Error(`Groq ${res.status}: ${body.slice(0, 300)}`);
    }

    const data = await res.json();
    const content: string = data.choices?.[0]?.message?.content ?? "";
    const tokens: number = data.usage?.total_tokens ?? 0;
    usage.calls++;
    usage.liveCalls++;
    usage.tokens += tokens;
    if (file) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify({ content, tokens, model } satisfies Cached));
    }
    return content;
  }
}

/** Pulls the first JSON object out of a model reply. */
export function parseJSON<T = Record<string, unknown>>(text: string): T | null {
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(text.slice(start, i + 1)) as T;
      } catch {
        return null;
      }
    }
  }
  return null;
}

// Offline stand-in used only by tests (LLM_MOCK=1).
function mockReply(messages: Msg[]): string {
  const last = messages[messages.length - 1].content;
  if (last.includes("Write two search queries")) return JSON.stringify({ queries: ["first query", "second query"] });
  if (last.includes('"action"')) {
    const searches = (last.match(/^Search \d+:/gm) ?? []).length;
    return searches < 2
      ? JSON.stringify({ thought: "Need the second page.", action: "search", query: "follow up" })
      : JSON.stringify({ thought: "I have both pages.", action: "answer", answer: "mock", sources: [] });
  }
  return JSON.stringify({ answer: "mock", sources: [] });
}
