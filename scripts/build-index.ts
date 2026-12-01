/**
 * Build the retrieval index: split documents into sentences and chunks,
 * embed everything with the same model the browser uses, fit a PCA map per
 * chunk size, and write src/data/index.json.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CHUNK_PRESETS, chunkSentences, splitSentences } from "../src/rag/chunk";
import { MODEL_DIM, MODEL_ID } from "../src/rag/model";
import { alignPca, fitPca, project } from "../src/rag/pca";
import { rankChunks } from "../src/rag/retrieve";
import type {
  Chunk,
  ChunkIndex,
  ChunkPresetId,
  Doc,
  Pca,
  RagIndex,
  Sentence,
} from "../src/rag/types";
import { round } from "../src/rag/vector";
import { loadEmbedder } from "./embedder";
import { PRESET_QUESTIONS } from "./questions";

const root = path.resolve(import.meta.dirname, "..");
const DOC_ORDER = ["coffee", "sleep", "deep-sea", "volcanoes", "moon"];

function readDocs(): Doc[] {
  const dir = path.join(root, "content/docs");
  const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
  const docs = files.map((file) => {
    const raw = readFileSync(path.join(dir, file), "utf8");
    const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
    if (!match) throw new Error(`${file}: missing front matter`);
    const meta = Object.fromEntries(
      match[1].split("\n").map((line) => {
        const i = line.indexOf(":");
        return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
      }),
    );
    return {
      id: file.replace(/\.md$/, ""),
      title: meta.title,
      topic: meta.topic,
      text: match[2].trim(),
    };
  });
  return docs.sort((a, b) => DOC_ORDER.indexOf(a.id) - DOC_ORDER.indexOf(b.id));
}

async function main() {
  const embed = await loadEmbedder();
  const docs = readDocs();

  const sentences: Sentence[] = [];
  const firstIds = new Map<string, number>();
  for (const doc of docs) {
    firstIds.set(doc.id, sentences.length);
    sentences.push(...splitSentences(doc.id, doc.text));
  }
  console.log(`${docs.length} docs, ${sentences.length} sentences`);
  const sentenceVectors = (await embed(sentences.map((s) => s.text))).map((v) => round(v));

  const questions = await Promise.all(
    PRESET_QUESTIONS.map(async (q) => ({ ...q, vector: round((await embed([q.text]))[0]) })),
  );

  const indexes = {} as Record<ChunkPresetId, ChunkIndex>;
  let reference: Pca | undefined;
  // Medium first: it is the reference orientation for the other maps.
  for (const preset of [CHUNK_PRESETS.medium, CHUNK_PRESETS.small, CHUNK_PRESETS.large]) {
    const spans = docs.flatMap((doc) =>
      chunkSentences(
        doc.text,
        sentences.filter((s) => s.docId === doc.id),
        preset,
        firstIds.get(doc.id),
      ),
    );
    const vectors = await embed(spans.map((s) => s.text));
    const fitted = fitPca(vectors);
    const pca = reference ? alignPca(fitted, reference) : fitted;
    reference ??= pca;
    const chunks: Chunk[] = spans.map((span, i) => ({
      ...span,
      id: `${preset.id}:${span.docId}:${span.index}`,
      vector: round(vectors[i]),
      xy: round(project(pca, vectors[i]), 5) as [number, number],
    }));
    indexes[preset.id] = {
      preset,
      chunks,
      pca: {
        mean: round(pca.mean, 6),
        components: [round(pca.components[0], 6), round(pca.components[1], 6)],
        explained: [round([pca.explained[0]], 4)[0], round([pca.explained[1]], 4)[0]],
      },
    };

    console.log(
      `\n${preset.label}: ${chunks.length} chunks, PCA explains ${(
        (pca.explained[0] + pca.explained[1]) *
        100
      ).toFixed(1)}%`,
    );
    for (const q of questions) {
      const top = rankChunks(q.vector, chunks).slice(0, 3);
      console.log(
        `  ${q.text.padEnd(58)} ${top.map((m) => `${m.chunk.docId}:${m.score.toFixed(2)}`).join("  ")}`,
      );
    }
  }

  const index: RagIndex = {
    model: MODEL_ID,
    dim: MODEL_DIM,
    docs,
    sentences,
    sentenceVectors,
    questions,
    indexes,
  };
  const out = path.join(root, "src/data/index.json");
  writeFileSync(out, JSON.stringify(index));
  console.log(
    `\nWrote ${path.relative(root, out)} (${(JSON.stringify(index).length / 1024).toFixed(0)} KB)`,
  );
}

await main();
