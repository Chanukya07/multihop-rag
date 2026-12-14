// Embeddings with BAAI/bge-small-en-v1.5 (ONNX, 8-bit) via transformers.js.
// Runs in plain Node: at index time, in the eval, and in the API route.
export const EMBED_MODEL = "Xenova/bge-small-en-v1.5";
export const EMBED_DIM = 384;
export const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";

type Extractor = (texts: string[], opts: { pooling: "cls"; normalize: boolean }) => Promise<{ data: Float32Array }>;

let extractorPromise: Promise<Extractor> | null = null;

async function getExtractor(): Promise<Extractor> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const t = await import("@huggingface/transformers");
      // Serverless file systems are read-only except /tmp.
      if (process.env.VERCEL) t.env.cacheDir = "/tmp/hf-cache";
      const pipe = await t.pipeline("feature-extraction", EMBED_MODEL, { dtype: "q8" });
      return pipe as unknown as Extractor;
    })();
  }
  return extractorPromise;
}

/** Returns one L2-normalised vector per text, packed row by row. */
export async function embed(texts: string[]): Promise<Float32Array> {
  if (process.env.EMBED_MOCK === "1") return mockEmbed(texts);
  const ex = await getExtractor();
  const out = await ex(texts, { pooling: "cls", normalize: true });
  return out.data;
}

export async function embedQuery(q: string): Promise<Float32Array> {
  return embed([QUERY_PREFIX + q]);
}

export function passageText(title: string, sentences: string[]): string {
  return `${title}. ${sentences.join(" ").replace(/\s+/g, " ").trim()}`;
}

// Deterministic hashed bag-of-words vectors, for offline tests only.
function mockEmbed(texts: string[]): Float32Array {
  const out = new Float32Array(texts.length * EMBED_DIM);
  texts.forEach((t, r) => {
    for (const w of t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)) {
      let h = 2166136261;
      for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w.charCodeAt(i), 16777619);
      out[r * EMBED_DIM + (Math.abs(h) % EMBED_DIM)] += 1;
    }
    let n = 0;
    for (let i = 0; i < EMBED_DIM; i++) n += out[r * EMBED_DIM + i] ** 2;
    n = Math.sqrt(n) || 1;
    for (let i = 0; i < EMBED_DIM; i++) out[r * EMBED_DIM + i] /= n;
  });
  return out;
}
