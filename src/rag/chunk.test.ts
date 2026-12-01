import { describe, expect, it } from "vitest";
import { chunkSentences, countWords, splitSentences } from "./chunk";

const text =
  "Mount St. Helens erupted in 1980. It lost 400 meters of height! Was it the largest? No. The Moon moves 3.8 cm a year.";

describe("splitSentences", () => {
  it("splits on sentence ends but not on abbreviations or decimals", () => {
    const s = splitSentences("d", text).map((x) => x.text);
    expect(s).toEqual([
      "Mount St. Helens erupted in 1980.",
      "It lost 400 meters of height!",
      "Was it the largest?",
      "No.",
      "The Moon moves 3.8 cm a year.",
    ]);
  });

  it("keeps exact character offsets", () => {
    for (const s of splitSentences("d", text)) expect(text.slice(s.start, s.end)).toBe(s.text);
  });

  it("keeps a final sentence without punctuation", () => {
    expect(splitSentences("d", "One. Two three").map((s) => s.text)).toEqual(["One.", "Two three"]);
  });
});

describe("chunkSentences", () => {
  const doc = Array.from(
    { length: 12 },
    (_, i) => `Sentence number ${i} has exactly seven words.`,
  ).join(" ");
  const sentences = splitSentences("doc", doc);

  it("covers every sentence, in order, with one sentence of overlap", () => {
    const chunks = chunkSentences(doc, sentences, { targetWords: 20, overlapSentences: 1 });
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].sentenceIds[0]).toBe(0);
    expect(chunks.at(-1)!.sentenceIds.at(-1)).toBe(sentences.length - 1);
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].sentenceIds[0]).toBe(chunks[i - 1].sentenceIds.at(-1));
    }
  });

  it("reaches the target size (except the last chunk) and slices text from the document", () => {
    const chunks = chunkSentences(doc, sentences, { targetWords: 20, overlapSentences: 1 });
    for (const c of chunks) {
      if (c !== chunks.at(-1)) expect(c.wordCount).toBeGreaterThanOrEqual(20);
      expect(doc.slice(c.start, c.end)).toBe(c.text);
      expect(c.wordCount).toBe(countWords(c.text));
    }
  });

  it("offsets sentence ids for a shared sentence list", () => {
    const chunks = chunkSentences(doc, sentences, { targetWords: 1000, overlapSentences: 1 }, 50);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].sentenceIds[0]).toBe(50);
  });

  it("never loops when a single sentence exceeds the target", () => {
    const chunks = chunkSentences(doc, sentences, { targetWords: 1, overlapSentences: 1 });
    expect(chunks).toHaveLength(sentences.length);
  });
});
