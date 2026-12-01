import { describe, expect, it } from "vitest";
import { mapRanks, rankChunks, topK } from "./retrieve";
import { fakeChunk } from "./test-utils";

describe("rankChunks", () => {
  const chunks = [fakeChunk("a", [1, 0]), fakeChunk("b", [0.6, 0.8]), fakeChunk("c", [-1, 0])];

  it("orders by cosine similarity and numbers the ranks", () => {
    const ranked = rankChunks([1, 0], chunks);
    expect(ranked.map((m) => m.chunk.id)).toEqual(["a", "b", "c"]);
    expect(ranked.map((m) => m.rank)).toEqual([1, 2, 3]);
    expect(ranked[1].score).toBeCloseTo(0.6);
    expect(ranked[2].score).toBeCloseTo(-1);
  });

  it("ignores vector length", () => {
    expect(rankChunks([5, 0], chunks)[1].score).toBeCloseTo(0.6);
  });

  it("topK keeps the first k", () => {
    expect(topK(rankChunks([1, 0], chunks), 2)).toHaveLength(2);
    expect(topK(rankChunks([1, 0], chunks), 0)).toHaveLength(0);
  });
});

describe("mapRanks", () => {
  it("ranks by 2D distance", () => {
    const ranks = mapRanks([0, 0], [fakeChunk("far", [0], [5, 5]), fakeChunk("near", [0], [1, 0])]);
    expect(ranks.get("near")).toBe(1);
    expect(ranks.get("far")).toBe(2);
  });
});
