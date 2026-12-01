import { describe, expect, it } from "vitest";
import { composeAnswer, wordOverlap } from "./answer";
import { rankChunks } from "./retrieve";
import { fakeChunk } from "./test-utils";
import type { Sentence } from "./types";

const sentences: Sentence[] = [
  "Caffeine blocks adenosine receptors.",
  "This is why coffee keeps you awake.",
  "Coffee cherries are red.",
  "The Moon is tidally locked.",
].map((text, i) => ({ docId: i < 3 ? "coffee" : "moon", start: 0, end: text.length, text }));

const vectors = [
  [0.9, 0.1, 0],
  [0.85, 0.2, 0],
  [0.2, 0.9, 0],
  [0, 0, 1],
];

const chunks = [
  fakeChunk("coffee:0", [0.8, 0.4, 0], [0, 0], [0, 1]),
  fakeChunk("coffee:1", [0.5, 0.8, 0], [0, 0], [1, 2]),
  fakeChunk("moon:0", [0, 0, 1], [0, 0], [3]),
];

describe("composeAnswer", () => {
  it("picks the most similar sentences and cites the chunk that holds them", () => {
    const query = [1, 0.1, 0];
    const top = rankChunks(query, chunks).slice(0, 2);
    const answer = composeAnswer(query, top, sentences, vectors);
    expect(answer.found).toBe(true);
    expect(answer.parts.map((p) => p.sentenceId)).toEqual([0, 1]);
    for (const p of answer.parts) {
      const cited = top[p.citation - 1].chunk;
      expect(cited.id).toBe(p.chunkId);
      expect(cited.sentenceIds).toContain(p.sentenceId);
    }
  });

  it("gives an overlapping sentence the higher-ranked chunk's citation", () => {
    const query = [1, 0.1, 0];
    const top = rankChunks(query, chunks).slice(0, 2);
    const s1 = composeAnswer(query, top, sentences, vectors).candidates.find(
      (c) => c.sentenceId === 1,
    )!;
    expect(s1.citation).toBe(1);
  });

  it("adds the sentence before a 'This…' sentence for context", () => {
    const query = [0.85, 0.2, 0];
    // Only the second coffee chunk is retrieved first, so sentence 1 wins alone.
    const top = rankChunks(query, chunks).slice(0, 2);
    const answer = composeAnswer(query, top, sentences, [[0.5, 0.5, 0.7], ...vectors.slice(1)]);
    const ids = answer.parts.map((p) => p.sentenceId);
    expect(ids.indexOf(0)).toBe(ids.indexOf(1) - 1);
    expect(answer.parts.find((p) => p.sentenceId === 0)?.context).toBe(true);
  });

  it("declines when nothing is similar enough", () => {
    const query = [0, 0, -1];
    const top = rankChunks(query, chunks).slice(0, 2);
    const answer = composeAnswer(query, top, sentences, vectors);
    expect(answer.found).toBe(false);
    expect(answer.parts).toEqual([]);
  });
});

describe("wordOverlap", () => {
  it("is 1 for identical word sets and 0 for disjoint ones", () => {
    expect(wordOverlap("The Moon.", "the moon")).toBe(1);
    expect(wordOverlap("coffee", "volcano")).toBe(0);
  });
});
