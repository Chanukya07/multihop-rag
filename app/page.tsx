import { Demo } from "@/components/Demo";
import { Results } from "@/components/Results";
import { getSiteData } from "@/lib/site-data";

export const dynamic = "force-static";

const REPO = "https://github.com/Chanukya07/multihop-rag";

function Mark() {
  return (
    <svg width="34" height="18" viewBox="0 0 34 18" aria-hidden="true">
      <path d="M4 13 C 11 13, 11 5, 17 5 S 23 13, 30 13" fill="none" stroke="var(--hop-1)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="4" cy="13" r="3.5" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2" />
      <circle cx="17" cy="5" r="3.5" fill="var(--hop-2)" />
      <circle cx="30" cy="13" r="3.5" fill="var(--ink)" />
    </svg>
  );
}

export default function Page() {
  const data = getSiteData();
  const paragraphs = data.meta?.paragraphs ?? data.retrieval?.paragraphs;

  return (
    <>
      <header className="masthead">
        <a className="wordmark" href="#top">
          <Mark />
          Two Hops
        </a>
        <nav aria-label="Sections">
          <a href="#results">Results</a>
          <a href="#how">How it works</a>
          <a href={REPO}>Code</a>
        </nav>
      </header>

      <main id="top">
        <section className="intro">
          <h1>Some questions need two pages.</h1>
          <p className="lede">
            &ldquo;Who coached The Human Highlight Film in 1990&ndash;91?&rdquo; One page says the nickname belongs to Dominique
            Wilkins. A second page says who coached his team that season. This agent searches{" "}
            {paragraphs ? `${paragraphs.toLocaleString("en-US")} Wikipedia paragraphs` : "a pool of Wikipedia paragraphs"}, reads what it
            finds, and goes back for the page it still needs.
          </p>
        </section>

        <Demo examples={data.examples} ready={data.ready} />

        <Results retrieval={data.retrieval} answers={data.answers} />

        <section className="how" id="how" aria-labelledby="how-title">
          <h2 id="how-title">How it works</h2>
          <ol className="pipeline">
            <li>
              <h3>Build a haystack</h3>
              <p>
                500 questions from the HotpotQA dev set, with every paragraph attached to them pooled into one collection. Each question&rsquo;s
                two needed pages hide among thousands, not among its own ten.
              </p>
            </li>
            <li>
              <h3>Search two ways at once</h3>
              <p>
                Keyword search (BM25) and embeddings (bge-small, run in Node with transformers.js) are merged with reciprocal rank fusion. The
                index is a small file searched in memory, so there&rsquo;s no database.
              </p>
            </li>
            <li>
              <h3>Answer three ways</h3>
              <p>
                One search with the question. A split question, where the model writes two searches up front. And an agent that searches,
                reads, and decides whether to search again, up to four times.
              </p>
            </li>
            <li>
              <h3>Score every run</h3>
              <p>
                Exact match and F1 with HotpotQA&rsquo;s own scoring, whether both needed pages were found and cited, and the model calls,
                tokens and time each answer cost. Every model reply is cached, so the eval reruns for free.
              </p>
            </li>
          </ol>
        </section>
      </main>

      <footer className="colophon">
        <p>
          Questions and paragraphs from <a href="https://hotpotqa.github.io/">HotpotQA</a> (CC BY-SA 4.0). Answers by open models on Groq.
          Built by Nadipalli Chanukya. <a href={REPO}>Source on GitHub</a>.
        </p>
      </footer>
    </>
  );
}
