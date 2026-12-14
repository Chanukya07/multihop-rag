"""Download the HotpotQA dev set (distractor setting) and build the sample used here.

Writes:
  data/questions.json  500 questions; the first 100 (split="test") are the eval set
  data/corpus.json     every paragraph attached to those 500 questions, deduplicated by title

Pooling 500 questions' paragraphs into one corpus (~5,000 paragraphs) means each
question's two gold pages hide among thousands, not among its own 10.
"""
import json
import os
import random
import sys
import urllib.request

SEED = 42
POOL = 500
TEST = 100
CMU_URL = "http://curtis.ml.cmu.edu/datasets/hotpot/hotpot_dev_distractor_v1.json"
HF_PARQUET_API = "https://datasets-server.huggingface.co/parquet?dataset=hotpotqa/hotpot_qa&config=distractor&split=validation"

OUT = os.path.join(os.path.dirname(__file__), "..", "data")


def from_cmu():
    print("Downloading", CMU_URL, file=sys.stderr)
    with urllib.request.urlopen(CMU_URL, timeout=120) as r:
        raw = json.load(r)
    for ex in raw:
        yield {
            "id": ex["_id"],
            "question": ex["question"],
            "answer": ex["answer"],
            "type": ex["type"],
            "level": ex["level"],
            "gold": sorted({t for t, _ in ex["supporting_facts"]}),
            "context": [(t, s) for t, s in ex["context"]],
        }


def from_hf():
    import io
    import pyarrow.parquet as pq  # installed by the workflow only for this fallback

    with urllib.request.urlopen(HF_PARQUET_API, timeout=60) as r:
        files = json.load(r)["parquet_files"]
    for f in files:
        print("Downloading", f["url"], file=sys.stderr)
        with urllib.request.urlopen(f["url"], timeout=300) as r:
            table = pq.read_table(io.BytesIO(r.read()))
        for ex in table.to_pylist():
            ctx = ex["context"]
            yield {
                "id": ex["id"],
                "question": ex["question"],
                "answer": ex["answer"],
                "type": ex["type"],
                "level": ex["level"],
                "gold": sorted(set(ex["supporting_facts"]["title"])),
                "context": list(zip(ctx["title"], ctx["sentences"])),
            }


def main():
    try:
        rows = list(from_cmu())
    except Exception as e:  # noqa: BLE001
        print(f"CMU download failed ({e}); using the Hugging Face copy", file=sys.stderr)
        rows = list(from_hf())
    rows.sort(key=lambda r: r["id"])
    print(f"{len(rows)} dev questions", file=sys.stderr)

    rng = random.Random(SEED)
    sample = rng.sample(rows, POOL)

    corpus, by_title = [], {}
    questions = []
    for i, ex in enumerate(sample):
        for title, sents in ex["context"]:
            if title not in by_title:
                by_title[title] = len(corpus)
                corpus.append({"id": len(corpus), "title": title, "sentences": [s for s in sents]})
        missing = [g for g in ex["gold"] if g not in by_title]
        assert not missing, f"gold page missing from corpus: {missing}"
        questions.append(
            {
                "id": ex["id"],
                "question": ex["question"],
                "answer": ex["answer"],
                "type": ex["type"],
                "level": ex["level"],
                "gold": ex["gold"],
                "split": "test" if i < TEST else "pool",
            }
        )

    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "questions.json"), "w") as f:
        json.dump(questions, f, ensure_ascii=False, indent=1)
    with open(os.path.join(OUT, "corpus.json"), "w") as f:
        json.dump(corpus, f, ensure_ascii=False)
    types = {}
    for q in questions[:TEST]:
        types[q["type"]] = types.get(q["type"], 0) + 1
    print(f"{len(questions)} questions, {len(corpus)} paragraphs, test types {types}", file=sys.stderr)


if __name__ == "__main__":
    main()
