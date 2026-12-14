const STOP = new Set(
  "a an and are as at be by for from has he in is it its of on or that the to was were will with which who what when where why how did do does this these those".split(" "),
);

export function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !STOP.has(t));
}

export class BM25 {
  private docs: Map<string, number>[] = [];
  private lens: number[] = [];
  private df = new Map<string, number>();
  private avgLen = 0;

  constructor(texts: string[], private k1 = 1.2, private b = 0.75) {
    for (const t of texts) {
      const tf = new Map<string, number>();
      const toks = tokenize(t);
      for (const w of toks) tf.set(w, (tf.get(w) ?? 0) + 1);
      for (const w of tf.keys()) this.df.set(w, (this.df.get(w) ?? 0) + 1);
      this.docs.push(tf);
      this.lens.push(toks.length);
    }
    this.avgLen = this.lens.reduce((a, b) => a + b, 0) / Math.max(1, this.lens.length);
  }

  scores(query: string): Float64Array {
    const n = this.docs.length;
    const out = new Float64Array(n);
    const q = [...new Set(tokenize(query))];
    for (const w of q) {
      const df = this.df.get(w);
      if (!df) continue;
      const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
      for (let i = 0; i < n; i++) {
        const tf = this.docs[i].get(w);
        if (!tf) continue;
        const norm = tf + this.k1 * (1 - this.b + (this.b * this.lens[i]) / this.avgLen);
        out[i] += (idf * tf * (this.k1 + 1)) / norm;
      }
    }
    return out;
  }
}
