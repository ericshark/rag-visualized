import type { ChunkPreset, ChunkPresetId, ChunkSpan, Sentence } from "./types";

export const CHUNK_PRESETS: Record<ChunkPresetId, ChunkPreset> = {
  small: { id: "small", label: "Small", targetWords: 40, overlapSentences: 1 },
  medium: { id: "medium", label: "Medium", targetWords: 80, overlapSentences: 1 },
  large: { id: "large", label: "Large", targetWords: 150, overlapSentences: 1 },
};

const ABBREVIATIONS = new Set(["st", "mt", "dr", "mr", "mrs", "ms", "e.g", "i.e", "vs", "etc"]);

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/**
 * Split text into sentences, keeping exact character offsets.
 * A sentence ends at . ! or ? followed by whitespace (or the end),
 * unless the word before the period is a known abbreviation.
 */
export function splitSentences(docId: string, text: string): Sentence[] {
  const sentences: Sentence[] = [];
  let start = skipSpace(text, 0);
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    const atEnd = i === text.length - 1;
    if (!atEnd && !/\s/.test(text[i + 1])) continue;
    if (ch === ".") {
      const word = /([A-Za-z.]+)$/.exec(text.slice(start, i))?.[1]?.toLowerCase();
      if (word && ABBREVIATIONS.has(word)) continue;
    }
    sentences.push({ docId, start, end: i + 1, text: text.slice(start, i + 1) });
    start = skipSpace(text, i + 1);
    i = start - 1;
  }
  if (start < text.length) {
    const rest = text.slice(start).trimEnd();
    if (rest) sentences.push({ docId, start, end: start + rest.length, text: rest });
  }
  return sentences;
}

function skipSpace(text: string, from: number): number {
  let i = from;
  while (i < text.length && /\s/.test(text[i])) i++;
  return i;
}

/**
 * Greedy sentence-aware chunking: add whole sentences until the chunk reaches
 * the target word count, then start the next chunk with the last
 * `overlapSentences` sentences of the previous one.
 *
 * `sentences` are one document's sentences; `firstId` is the global index of
 * the first one so chunks can point back into a shared sentence list.
 */
export function chunkSentences(
  docText: string,
  sentences: Sentence[],
  preset: Pick<ChunkPreset, "targetWords" | "overlapSentences">,
  firstId = 0,
): ChunkSpan[] {
  const chunks: ChunkSpan[] = [];
  let i = 0;
  while (i < sentences.length) {
    let j = i;
    let words = 0;
    while (j < sentences.length && (words < preset.targetWords || j === i)) {
      words += countWords(sentences[j].text);
      j++;
    }
    // Avoid a tiny trailing chunk: fold a short remainder into this one.
    const remaining = sentences.slice(j).reduce((n, s) => n + countWords(s.text), 0);
    if (j < sentences.length && remaining < preset.targetWords * 0.35) {
      j = sentences.length;
    }
    const first = sentences[i];
    const last = sentences[j - 1];
    const text = docText.slice(first.start, last.end);
    chunks.push({
      docId: first.docId,
      index: chunks.length,
      start: first.start,
      end: last.end,
      sentenceIds: range(firstId + i, firstId + j),
      text,
      wordCount: countWords(text),
    });
    if (j >= sentences.length) break;
    const span = j - i;
    const overlap = Math.min(preset.overlapSentences, span - 1);
    i = j - overlap;
  }
  return chunks;
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from }, (_, k) => from + k);
}
