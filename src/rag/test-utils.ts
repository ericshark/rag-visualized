import type { Chunk } from "./types";

/** Minimal chunk for tests. */
export function fakeChunk(
  id: string,
  vector: number[],
  xy: [number, number] = [0, 0],
  sentenceIds: number[] = [],
): Chunk {
  return {
    id,
    docId: id.split(":")[0],
    index: 0,
    start: 0,
    end: 0,
    text: id,
    wordCount: 1,
    sentenceIds,
    vector,
    xy,
  };
}
