import type { Match } from "./retrieve";
import type { Sentence, Vector } from "./types";
import { cosine } from "./vector";

export const NOT_FOUND_THRESHOLD = 0.3;

export interface AnswerPart {
  sentenceId: number;
  text: string;
  score: number;
  /** 1-based citation number = position of the cited chunk in the top-k list. */
  citation: number;
  chunkId: string;
  /** Added only to give context to the sentence after it. */
  context?: boolean;
}

export interface Answer {
  found: boolean;
  parts: AnswerPart[];
  /** Sentences considered, best first, for the "why these" view. */
  candidates: AnswerPart[];
}

export interface ComposeOptions {
  maxSentences?: number;
  /** Keep sentences scoring at least this share of the best sentence score. */
  relativeCutoff?: number;
  minScore?: number;
}

/**
 * Extractive answer: pick the sentences from the retrieved chunks that are most
 * similar to the question, and cite the best-ranked chunk that contains each one.
 */
export function composeAnswer(
  query: Vector,
  matches: Match[],
  sentences: Sentence[],
  sentenceVectors: Vector[],
  options: ComposeOptions = {},
): Answer {
  const { maxSentences = 3, relativeCutoff = 0.8, minScore = NOT_FOUND_THRESHOLD } = options;

  const seen = new Map<number, AnswerPart>();
  matches.forEach((m, i) => {
    for (const sid of m.chunk.sentenceIds) {
      if (seen.has(sid)) continue; // overlap: keep the higher-ranked chunk's citation
      seen.set(sid, {
        sentenceId: sid,
        text: sentences[sid].text,
        score: cosine(query, sentenceVectors[sid]),
        citation: i + 1,
        chunkId: m.chunk.id,
      });
    }
  });

  const candidates = [...seen.values()].sort((a, b) => b.score - a.score);
  const best = candidates[0]?.score ?? 0;
  const topChunk = matches[0]?.score ?? 0;
  if (!candidates.length || Math.max(best, topChunk) < minScore) {
    return { found: false, parts: [], candidates };
  }

  const picked: AnswerPart[] = [];
  for (const c of candidates) {
    if (picked.length >= maxSentences) break;
    if (c.score < best * relativeCutoff || c.score < minScore * 0.8) break;
    if (picked.some((p) => wordOverlap(p.text, c.text) > 0.6)) continue;
    picked.push(c);
  }

  // A sentence like "This is why…" needs the sentence before it to make sense.
  const parts: AnswerPart[] = [];
  const used = new Set<number>();
  for (const p of picked) {
    const prev = seen.get(p.sentenceId - 1);
    if (
      ANAPHORIC.test(p.text) &&
      prev &&
      sentences[prev.sentenceId].docId === sentences[p.sentenceId].docId &&
      !used.has(prev.sentenceId)
    ) {
      // Cite the same chunk when it holds both sentences; otherwise the one that holds this one.
      const own = matches.find((m) => m.chunk.id === p.chunkId);
      const sameChunk = own?.chunk.sentenceIds.includes(prev.sentenceId);
      parts.push({
        ...prev,
        citation: sameChunk ? p.citation : prev.citation,
        chunkId: sameChunk ? p.chunkId : prev.chunkId,
        context: true,
      });
      used.add(prev.sentenceId);
    }
    if (!used.has(p.sentenceId)) {
      parts.push(p);
      used.add(p.sentenceId);
    }
  }
  return { found: parts.length > 0, parts, candidates };
}

const ANAPHORIC = /^(This|These|That|Those|It|They|Here|Such)\b/;

function words(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
}

/** Jaccard overlap of word sets, used to drop near-duplicate sentences. */
export function wordOverlap(a: string, b: string): number {
  const wa = words(a);
  const wb = words(b);
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  const union = wa.size + wb.size - inter;
  return union === 0 ? 0 : inter / union;
}
