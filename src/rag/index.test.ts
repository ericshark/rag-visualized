import { describe, expect, it } from "vitest";
import raw from "../data/index.json";
import { composeAnswer } from "./answer";
import { project } from "./pca";
import { rankChunks } from "./retrieve";
import type { RagIndex } from "./types";
import { norm } from "./vector";

const index = raw as unknown as RagIndex;

const EXPECTED: Record<string, string> = {
  caffeine: "sleep",
  explode: "volcanoes",
  glow: "deep-sea",
  "same-side": "moon",
  tides: "moon",
  "deep-sleep": "sleep",
  roast: "coffee",
  climate: "volcanoes",
};

describe("generated index", () => {
  it("has unit-length 384-number vectors", () => {
    expect(index.dim).toBe(384);
    for (const c of index.indexes.medium.chunks) {
      expect(c.vector).toHaveLength(384);
      expect(norm(c.vector)).toBeCloseTo(1, 2);
    }
  });

  for (const ci of Object.values(index.indexes)) {
    it(`${ci.preset.id}: stored map positions match the stored PCA`, () => {
      for (const c of ci.chunks.slice(0, 10)) {
        const [x, y] = project(ci.pca, c.vector);
        expect(x).toBeCloseTo(c.xy[0], 2);
        expect(y).toBeCloseTo(c.xy[1], 2);
      }
    });

    it(`${ci.preset.id}: example questions retrieve the right article`, () => {
      for (const q of index.questions) {
        const top = rankChunks(q.vector, ci.chunks)[0];
        if (EXPECTED[q.id]) expect(top.chunk.docId, q.text).toBe(EXPECTED[q.id]);
      }
    });
  }

  it("declines the off-topic example question", () => {
    const q = index.questions.find((x) => x.id === "world-cup")!;
    const top = rankChunks(q.vector, index.indexes.medium.chunks).slice(0, 4);
    expect(composeAnswer(q.vector, top, index.sentences, index.sentenceVectors).found).toBe(false);
  });

  it("answers the on-topic example questions with valid citations", () => {
    for (const q of index.questions.filter((x) => EXPECTED[x.id])) {
      const top = rankChunks(q.vector, index.indexes.medium.chunks).slice(0, 4);
      const answer = composeAnswer(q.vector, top, index.sentences, index.sentenceVectors);
      expect(answer.found, q.text).toBe(true);
      for (const p of answer.parts)
        expect(top[p.citation - 1].chunk.sentenceIds).toContain(p.sentenceId);
    }
  });
});
