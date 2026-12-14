import assert from "node:assert/strict";
import { test } from "node:test";
import { bothFound, exactMatch, f1, normalizeAnswer, reciprocalRank } from "./metrics";
import { parseJSON } from "./llm";

test("normalizes like the official HotpotQA script", () => {
  assert.equal(normalizeAnswer("The  Chief of Protocol!"), "chief of protocol");
});

test("exact match and F1", () => {
  assert.equal(exactMatch("Chief of Protocol", "chief of protocol"), 1);
  assert.equal(f1("yes", "no"), 0);
  assert.equal(f1("Chief of Protocol", "Chief of Protocol of the United States").toFixed(2), "0.67");
});

test("page metrics", () => {
  assert.equal(bothFound(["A", "B", "C"], ["A", "C"]), 1);
  assert.equal(bothFound(["A", "B"], ["A", "C"]), 0);
  assert.equal(reciprocalRank(["X", "A"], ["A"]), 0.5);
});

test("parses JSON wrapped in prose", () => {
  assert.deepEqual(parseJSON('Sure: {"answer": "a {b}", "sources": []} done'), { answer: "a {b}", sources: [] });
});
