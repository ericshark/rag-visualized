import type { Chunk, Vector } from "./types";
import { cosine } from "./vector";

export interface Match {
  chunk: Chunk;
  score: number;
  /** 1-based rank among all chunks. */
  rank: number;
}

/** Score every chunk against the query, highest first. */
export function rankChunks(query: Vector, chunks: Chunk[]): Match[] {
  return chunks
    .map((chunk) => ({ chunk, score: cosine(query, chunk.vector), rank: 0 }))
    .sort((a, b) => b.score - a.score)
    .map((m, i) => ({ ...m, rank: i + 1 }));
}

export function topK(ranked: Match[], k: number): Match[] {
  return ranked.slice(0, Math.max(0, k));
}

/** 2D distance rank, to show where the flat map disagrees with true similarity. */
export function mapRanks(queryXy: [number, number], chunks: Chunk[]): Map<string, number> {
  const order = chunks
    .map((c) => ({ id: c.id, d: Math.hypot(c.xy[0] - queryXy[0], c.xy[1] - queryXy[1]) }))
    .sort((a, b) => a.d - b.d);
  return new Map(order.map((o, i) => [o.id, i + 1]));
}
