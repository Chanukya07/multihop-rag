# Two Hops: multi-hop question answering, measured

Some questions need two Wikipedia pages. *"What government position was held by the woman who portrayed Corliss Archer in the film Kiss and Tell?"* One page names the actress; a second page says what she did later, and that page is only findable once you know her name.

This project answers [HotpotQA](https://hotpotqa.github.io/) questions over a pool of about 5,000 Wikipedia paragraphs, three ways, and measures each:

| Method | What it does | Model calls |
|---|---|---|
| **One search** | Search with the question, answer from the top 5 paragraphs. | 1 |
| **Split question** | The model writes two searches up front, both run, then it answers. | 2 |
| **Agent** | Search with the question, read, then decide: answer, or search again for the missing page. Up to 4 searches. | 2 to 4 |

The demo page shows each search as a stop on a route, marks the pages HotpotQA says are needed, and shows which ones the answer cited.

## Results

All numbers are on the same 100 test questions, drawn with a fixed seed from the HotpotQA dev set (distractor setting).

### Answers

<!-- ANSWERS:START -->
_Running. Groq's free plan allows a limited number of requests a day, so the eval fills in over several days._
<!-- ANSWERS:END -->

- **Exact match / F1:** HotpotQA's official answer scoring.
- **Found both pages:** every page any search returned, checked against the two pages HotpotQA marks as needed.
- **Cited both pages:** the pages the model named as its sources.

### One search with the raw question

<!-- RETRIEVAL:START -->
| Search | Both pages in top 2 | Both in top 5 | Both in top 10 | Gold recall@5 | MRR |
|---|---|---|---|---|---|
| Keyword (BM25) | 25% | 53% | 81% | 76% | 0.87 |
| Embeddings (bge-small) | 56% | 78% | 89% | 89% | 0.93 |
| Hybrid (RRF) | 47% | 75% | 88% | 88% | 0.94 |

100 test questions, 4,920 paragraphs. Hybrid, both pages in top 5, by type: comparison questions 100% (n=30), bridge questions 64% (n=70).
<!-- RETRIEVAL:END -->

This is the search-only baseline. It needs no model calls, and it shows why one search is not enough: the second page of a bridge question usually shares few words with the question.

## How it works

1. **Haystack.** `scripts/prepare_data.py` samples 500 questions from the HotpotQA dev set (seed 42) and pools every paragraph attached to them into one corpus, deduplicated by title. Each question's two needed pages hide among thousands of paragraphs, not among its own ten. The first 100 questions are the test set.
2. **Search.** Keyword search (BM25, `lib/bm25.ts`) and embeddings (BAAI bge-small-en-v1.5, 8-bit ONNX, run in Node with transformers.js) are merged with reciprocal rank fusion (`lib/corpus.ts`). At this size the vectors fit in a 7 MB file searched in memory, so there's no vector database.
3. **Answer.** The three methods live in `lib/methods/`. They share the same search, the same answer rules and the same model, so the comparison isolates the search strategy.
4. **Eval.** `scripts/eval-retrieval.ts` scores search alone. `scripts/eval-answers.ts` runs every method on the test set with Groq, caches every model reply in `eval/cache`, and appends finished runs to `results/runs/`. A rerun never pays twice, and the recorded runs power the demo's replay mode.

### Working inside a free plan

Groq's free plan caps requests per minute and per day. The eval is built around that:

- A GitHub Actions workflow runs it once a day with a request budget (`MAX_LIVE_CALLS`, default 90) and commits its progress.
- It stops cleanly on the budget or on a long rate-limit wait, and picks up where it stopped the next day.
- Search-only numbers need no model and are computed as soon as the index is built.

## Run it locally

```bash
npm install
python3 scripts/prepare_data.py   # downloads HotpotQA dev, writes data/
npm run index                     # embeds ~5,000 paragraphs
npm run eval:retrieval            # search-only eval, no API key needed
GROQ_API_KEY=... npm run eval:answers
npm run readme                    # writes the tables above
GROQ_API_KEY=... npm run dev      # demo at http://localhost:3000
```

`npm test` runs the metric and parsing tests.

## Stack

Next.js on Vercel, transformers.js for embeddings, Groq for the model (`openai/gpt-oss-120b` by default; set `GROQ_MODEL` to change it), GitHub Actions for the index build and the daily eval.

## Data

Questions and paragraphs come from HotpotQA (Yang et al., 2018), licensed CC BY-SA 4.0.
