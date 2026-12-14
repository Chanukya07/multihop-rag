export type Paragraph = {
  id: number;
  title: string;
  sentences: string[];
};

export type Question = {
  id: string;
  question: string;
  answer: string;
  type: "bridge" | "comparison" | string;
  level: string;
  /** The two Wikipedia titles HotpotQA marks as needed to answer. */
  gold: string[];
  split: "test" | "pool";
};

export type Hit = {
  id: number;
  title: string;
  text: string;
  score: number;
};

export type Retriever = "dense" | "bm25" | "hybrid";

export type MethodName = "single" | "split" | "agent";

export type TraceEvent =
  | { type: "start"; method: MethodName; question: string }
  | { type: "thought"; text: string }
  | { type: "search"; step: number; query: string; hits: { id: number; title: string; snippet: string }[] }
  | { type: "answer"; answer: string; sources: string[] }
  | { type: "stats"; calls: number; tokens: number; ms: number }
  | { type: "error"; message: string };

export type RunResult = {
  method: MethodName;
  questionId: string;
  question: string;
  answer: string;
  sources: string[];
  retrievedTitles: string[];
  calls: number;
  tokens: number;
  ms: number;
  events: TraceEvent[];
};
