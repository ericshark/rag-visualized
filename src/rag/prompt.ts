import type { Match } from "./retrieve";
import type { Doc } from "./types";

export const SYSTEM_PROMPT =
  "Answer the question using only the numbered sources below. Cite every claim with its source number, like [1]. If the sources do not contain the answer, say you don't know.";

export interface PromptSection {
  kind: "system" | "source" | "question";
  label: string;
  text: string;
  citation?: number;
  chunkId?: string;
}

export function buildPrompt(question: string, matches: Match[], docs: Doc[]): PromptSection[] {
  const titles = new Map(docs.map((d) => [d.id, d.title]));
  return [
    { kind: "system", label: "Instructions", text: SYSTEM_PROMPT },
    ...matches.map((m, i) => ({
      kind: "source" as const,
      label: `[${i + 1}] ${titles.get(m.chunk.docId) ?? m.chunk.docId}`,
      text: m.chunk.text,
      citation: i + 1,
      chunkId: m.chunk.id,
    })),
    { kind: "question", label: "Question", text: question },
  ];
}

export function promptToText(sections: PromptSection[]): string {
  return sections.map((s) => `${s.label}:\n${s.text}`).join("\n\n");
}

/** Rough token estimate: about four characters per token for English text. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
