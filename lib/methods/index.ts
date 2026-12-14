import type { MethodName, RunResult } from "../types";
import { runAgent } from "./agent";
import type { Ctx } from "./common";
import { runSingle } from "./single";
import { runSplit } from "./split";

export const METHODS: Record<MethodName, (ctx: Ctx, id: string, q: string) => Promise<RunResult>> = {
  single: runSingle,
  split: runSplit,
  agent: runAgent,
};

export const METHOD_LABELS: Record<MethodName, string> = {
  single: "One search",
  split: "Split question",
  agent: "Agent",
};

export type { Ctx };
