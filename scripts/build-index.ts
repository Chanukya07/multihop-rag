// Embeds every paragraph in data/corpus.json into data/embeddings.bin (float32, row = paragraph id).
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../lib/corpus";
import { EMBED_DIM, EMBED_MODEL, embed, passageText } from "../lib/embed";
import type { Paragraph } from "../lib/types";

async function main() {
  const corpus: Paragraph[] = JSON.parse(readFileSync(path.join(DATA_DIR, "corpus.json"), "utf8"));
  const out = new Float32Array(corpus.length * EMBED_DIM);
  const batch = 32;
  const t0 = Date.now();
  for (let i = 0; i < corpus.length; i += batch) {
    const slice = corpus.slice(i, i + batch);
    const vecs = await embed(slice.map((p) => passageText(p.title, p.sentences)));
    out.set(vecs, i * EMBED_DIM);
    if ((i / batch) % 20 === 0) console.log(`${i + slice.length}/${corpus.length} paragraphs`);
  }
  writeFileSync(path.join(DATA_DIR, "embeddings.bin"), Buffer.from(out.buffer));
  writeFileSync(
    path.join(DATA_DIR, "meta.json"),
    JSON.stringify({ model: EMBED_MODEL, dtype: "q8", dim: EMBED_DIM, paragraphs: corpus.length }, null, 2) + "\n",
  );
  console.log(`Embedded ${corpus.length} paragraphs in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
