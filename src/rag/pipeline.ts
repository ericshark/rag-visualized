import { composeAnswer, type Answer } from "./answer";
import { project } from "./pca";
import { buildPrompt, type PromptSection } from "./prompt";
import { mapRanks, rankChunks, topK, type Match } from "./retrieve";
import type { ChunkIndex, RagIndex, Vector } from "./types";

export interface PipelineResult {
  ranked: Match[];
  top: Match[];
  queryXy: [number, number];
  /** Rank of each chunk by 2D distance on the map. */
  mapRank: Map<string, number>;
  answer: Answer;
  prompt: PromptSection[];
  /** chunk id -> citation number, for chunks in the top-k. */
  citations: Map<string, number>;
}

/** Everything that depends on the question: retrieval, map position, prompt, answer. */
export function runPipeline(
  index: RagIndex,
  chunkIndex: ChunkIndex,
  question: string,
  vector: Vector,
  k: number,
): PipelineResult {
  const ranked = rankChunks(vector, chunkIndex.chunks);
  const top = topK(ranked, k);
  const queryXy = project(chunkIndex.pca, vector);
  return {
    ranked,
    top,
    queryXy,
    mapRank: mapRanks(queryXy, chunkIndex.chunks),
    answer: composeAnswer(vector, top, index.sentences, index.sentenceVectors),
    prompt: buildPrompt(question, top, index.docs),
    citations: new Map(top.map((m, i) => [m.chunk.id, i + 1])),
  };
}
