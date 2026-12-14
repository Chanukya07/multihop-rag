// Answer scoring follows HotpotQA's official hotpot_evaluate_v1.py.

export function normalizeAnswer(s: string): string {
  let t = s.toLowerCase();
  t = t.replace(/[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/g, "");
  t = t.replace(/\b(a|an|the)\b/g, " ");
  return t.split(/\s+/).filter(Boolean).join(" ");
}

export function exactMatch(pred: string, gold: string): number {
  return normalizeAnswer(pred) === normalizeAnswer(gold) ? 1 : 0;
}

export function f1(pred: string, gold: string): number {
  const p = normalizeAnswer(pred);
  const g = normalizeAnswer(gold);
  const special = ["yes", "no", "noanswer"];
  if ((special.includes(p) || special.includes(g)) && p !== g) return 0;
  const pt = p.split(" ").filter(Boolean);
  const gt = g.split(" ").filter(Boolean);
  if (pt.length === 0 || gt.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const w of gt) counts.set(w, (counts.get(w) ?? 0) + 1);
  let same = 0;
  for (const w of pt) {
    const c = counts.get(w) ?? 0;
    if (c > 0) {
      same++;
      counts.set(w, c - 1);
    }
  }
  if (same === 0) return 0;
  const precision = same / pt.length;
  const recall = same / gt.length;
  return (2 * precision * recall) / (precision + recall);
}

/** Share of gold titles present in the retrieved list (0, 0.5 or 1 for HotpotQA). */
export function goldRecall(retrieved: string[], gold: string[]): number {
  const set = new Set(retrieved);
  return gold.filter((g) => set.has(g)).length / gold.length;
}

export function bothFound(retrieved: string[], gold: string[]): number {
  return goldRecall(retrieved, gold) === 1 ? 1 : 0;
}

/** Reciprocal rank of the first gold title. */
export function reciprocalRank(retrieved: string[], gold: string[]): number {
  const i = retrieved.findIndex((t) => gold.includes(t));
  return i === -1 ? 0 : 1 / (i + 1);
}

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function percentile(xs: number[], p: number): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1);
  return s[Math.max(0, i)];
}
