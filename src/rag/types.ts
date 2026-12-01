export type Vector = number[];

export interface Doc {
  id: string;
  title: string;
  topic: string;
  text: string;
}

/** A sentence span inside one document's text. */
export interface Sentence {
  docId: string;
  start: number;
  end: number;
  text: string;
}

export interface ChunkSpan {
  docId: string;
  /** Position of this chunk within its document (0-based). */
  index: number;
  start: number;
  end: number;
  /** Global sentence indexes covered by the chunk. */
  sentenceIds: number[];
  text: string;
  wordCount: number;
}

export interface Chunk extends ChunkSpan {
  id: string;
  vector: Vector;
  xy: [number, number];
}

export interface Pca {
  mean: Vector;
  components: [Vector, Vector];
  /** Share of total variance captured by each axis. */
  explained: [number, number];
}

export type ChunkPresetId = "small" | "medium" | "large";

export interface ChunkPreset {
  id: ChunkPresetId;
  label: string;
  targetWords: number;
  overlapSentences: number;
}

export interface ChunkIndex {
  preset: ChunkPreset;
  chunks: Chunk[];
  pca: Pca;
}

export interface PresetQuestion {
  id: string;
  text: string;
  vector: Vector;
}

export interface RagIndex {
  model: string;
  dim: number;
  docs: Doc[];
  sentences: Sentence[];
  sentenceVectors: Vector[];
  questions: PresetQuestion[];
  indexes: Record<ChunkPresetId, ChunkIndex>;
}
