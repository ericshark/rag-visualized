import { Fragment, useMemo, useState } from "react";
import { NOT_FOUND_THRESHOLD } from "../rag/answer";
import { CHUNK_PRESETS } from "../rag/chunk";
import type { PipelineResult } from "../rag/pipeline";
import { estimateTokens, promptToText } from "../rag/prompt";
import { rankChunks } from "../rag/retrieve";
import type { Chunk, ChunkIndex, ChunkPresetId, RagIndex, Vector } from "../rag/types";
import { topicColor } from "../topics";
import { VectorGrid, VectorLegend } from "./VectorGrid";

export interface PanelProps {
  index: RagIndex;
  chunkIndex: ChunkIndex;
  chunkSize: ChunkPresetId;
  onChunkSize: (id: ChunkPresetId) => void;
  question: string;
  queryVector: Vector;
  result: PipelineResult;
  k: number;
  onK: (k: number) => void;
  selectedId: string | null;
  focusId: string | null;
  onSelect: (id: string) => void;
  onFocus: (id: string | null) => void;
}

const docTitle = (index: RagIndex, id: string) => index.docs.find((d) => d.id === id)?.title ?? id;

/* 1 ─ Documents */
export function DocumentsPanel({ index }: PanelProps) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <p className="lede">
        A RAG system starts with the material it is allowed to quote. Here that is five short
        articles. The system never answers from memory, only from these texts.
      </p>
      <ul className="doc-list">
        {index.docs.map((doc) => {
          const isOpen = open === doc.id;
          return (
            <li
              key={doc.id}
              className="doc-card"
              style={{ "--topic": topicColor(doc.id) } as React.CSSProperties}
            >
              <button
                type="button"
                className="doc-head"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : doc.id)}
              >
                <span className="doc-title">{doc.title}</span>
                <span className="muted">{doc.text.split(/\s+/).length} words</span>
              </button>
              <p className={isOpen ? "doc-body" : "doc-body is-clamped"}>{doc.text}</p>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* 2 ─ Chunks */
export function ChunksPanel(props: PanelProps) {
  const { index, chunkIndex, chunkSize, onChunkSize, selectedId, onSelect, onFocus } = props;
  const selected = chunkIndex.chunks.find((c) => c.id === selectedId);
  const [docId, setDocId] = useState(selected?.docId ?? index.docs[0].id);
  const activeDoc = selected?.docId ?? docId;
  const doc = index.docs.find((d) => d.id === activeDoc)!;
  const chunks = chunkIndex.chunks.filter((c) => c.docId === doc.id);
  const avg = Math.round(
    chunkIndex.chunks.reduce((s, c) => s + c.wordCount, 0) / chunkIndex.chunks.length,
  );

  // Which chunks cover each sentence, to show overlap.
  const sentenceIds = [...new Set(chunks.flatMap((c) => c.sentenceIds))].sort((a, b) => a - b);
  const coverage = new Map<number, Chunk[]>();
  for (const c of chunks)
    for (const s of c.sentenceIds) coverage.set(s, [...(coverage.get(s) ?? []), c]);

  return (
    <>
      <p className="lede">
        Whole articles are too long to compare with a short question, so each one is split into
        passages called chunks. Chunks end on sentence boundaries, and each chunk repeats the last
        sentence of the one before it so an idea that spans the cut is not lost.
      </p>
      <ChunkSizeControl value={chunkSize} onChange={onChunkSize} />
      <p className="stat-line">
        <b>{chunkIndex.chunks.length}</b> chunks in total, about <b>{avg}</b> words each.
      </p>
      <div className="tabs" role="tablist" aria-label="Document">
        {index.docs.map((d) => (
          <button
            key={d.id}
            role="tab"
            type="button"
            aria-selected={d.id === doc.id}
            className="tab"
            onClick={() => setDocId(d.id)}
            style={{ "--topic": topicColor(d.id) } as React.CSSProperties}
          >
            {d.topic}
          </button>
        ))}
      </div>
      <div
        className="chunked-text"
        style={{ "--topic": topicColor(doc.id) } as React.CSSProperties}
      >
        {sentenceIds.map((sid) => {
          const owners = coverage.get(sid) ?? [];
          const starter = owners.find((c) => c.sentenceIds[0] === sid);
          const primary = owners[owners.length - 1];
          const overlap = owners.length > 1;
          const isSel = owners.some((c) => c.id === selectedId);
          return (
            <Fragment key={sid}>
              {starter && (
                <button
                  type="button"
                  className={`chunk-marker ${starter.id === selectedId ? "is-sel" : ""}`}
                  onClick={() => onSelect(starter.id)}
                  onMouseEnter={() => onFocus(starter.id)}
                  onMouseLeave={() => onFocus(null)}
                  aria-label={`Select chunk ${starter.index + 1}`}
                >
                  {starter.index + 1}
                </button>
              )}
              <span
                className={`sent chunk-${primary.index % 2 ? "odd" : "even"} ${overlap ? "is-overlap" : ""} ${isSel ? "is-sel" : ""}`}
                title={overlap ? "This sentence is in two chunks (overlap)" : undefined}
              >
                {index.sentences[sid].text}
              </span>{" "}
            </Fragment>
          );
        })}
      </div>
      <p className="key-line">
        <span className="key key-overlap" /> overlap shared by two chunks
      </p>
    </>
  );
}

export function ChunkSizeControl({
  value,
  onChange,
}: {
  value: ChunkPresetId;
  onChange: (id: ChunkPresetId) => void;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label="Chunk size">
      {Object.values(CHUNK_PRESETS).map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={value === p.id}
          onClick={() => onChange(p.id)}
        >
          {p.label} <span className="muted">~{p.targetWords} words</span>
        </button>
      ))}
    </div>
  );
}

/* 3 ─ Embeddings */
export function EmbedPanel(props: PanelProps) {
  const { index, chunkIndex, selectedId, onSelect, onFocus } = props;
  const chunk = chunkIndex.chunks.find((c) => c.id === selectedId) ?? chunkIndex.chunks[0];
  const neighbors = useMemo(
    () => rankChunks(chunk.vector, chunkIndex.chunks).slice(1, 5),
    [chunk, chunkIndex],
  );
  return (
    <>
      <p className="lede">
        An embedding model reads each chunk and outputs a list of {index.dim} numbers. Texts with
        similar meaning get similar lists, even when they share no words. This demo uses{" "}
        <code>all-MiniLM-L6-v2</code>, a small open model.
      </p>
      <ChunkPicker {...props} chunk={chunk} />
      <blockquote
        className="chunk-quote"
        style={{ "--topic": topicColor(chunk.docId) } as React.CSSProperties}
      >
        {chunk.text}
      </blockquote>
      <div className="arrow-down" aria-hidden="true">
        embedding model
      </div>
      <VectorGrid
        vector={chunk.vector}
        label={`Chunk ${chunk.index + 1} as ${index.dim} numbers`}
      />
      <VectorLegend />
      <h3 className="sub">Closest chunks to this one</h3>
      <ol className="neighbor-list">
        {neighbors.map((m) => (
          <li key={m.chunk.id}>
            <button
              type="button"
              onClick={() => onSelect(m.chunk.id)}
              onMouseEnter={() => onFocus(m.chunk.id)}
              onMouseLeave={() => onFocus(null)}
            >
              <span className="dot-swatch" style={{ background: topicColor(m.chunk.docId) }} />
              <span className="neighbor-text">{m.chunk.text}</span>
              <span className="score">{m.score.toFixed(2)}</span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

function ChunkPicker({ index, chunkIndex, onSelect, chunk }: PanelProps & { chunk: Chunk }) {
  return (
    <label className="picker">
      <span>Chunk</span>
      <select value={chunk.id} onChange={(e) => onSelect(e.target.value)}>
        {index.docs.map((d) => (
          <optgroup key={d.id} label={d.title}>
            {chunkIndex.chunks
              .filter((c) => c.docId === d.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.index + 1}. {c.text.slice(0, 48)}…
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/* 4 ─ Map */
export function MapPanel({ chunkIndex, index }: PanelProps) {
  const [a, b] = chunkIndex.pca.explained;
  return (
    <>
      <p className="lede">
        We cannot draw {index.dim} dimensions, so the map flattens them to two with principal
        component analysis (PCA). PCA finds the two directions along which the chunks differ most
        and plots every chunk along them.
      </p>
      <dl className="facts">
        <div>
          <dt>Horizontal axis</dt>
          <dd>{(a * 100).toFixed(0)}% of the variation</dd>
        </div>
        <div>
          <dt>Vertical axis</dt>
          <dd>{(b * 100).toFixed(0)}% of the variation</dd>
        </div>
      </dl>
      <p>
        The shaded islands show where each article's chunks gather. Articles on related subjects sit
        near each other: coffee and sleep share an edge, because both talk about caffeine and
        adenosine.
      </p>
      <p className="callout">
        The map is a shadow of the real space and loses most of the detail. Retrieval never uses the
        map. It compares the full {index.dim}-number vectors, so two dots that look close here can
        be far apart in reality.
      </p>
      <p className="muted">
        Hover a dot to read its chunk. Click a topic in the legend to hide it.
      </p>
    </>
  );
}

/* 5 ─ Query */
export function QueryPanel({ question, queryVector, result, index, chunkIndex }: PanelProps) {
  const best = result.top[0];
  return (
    <>
      <p className="lede">
        Your question goes through the same embedding model, so it lands in the same space as the
        chunks. The pin on the map shows where it falls.
      </p>
      <blockquote className="chunk-quote is-question">{question}</blockquote>
      <div className="arrow-down" aria-hidden="true">
        same model
      </div>
      <VectorGrid vector={queryVector} label="Your question as numbers" />
      {best && (
        <VectorGrid
          vector={best.chunk.vector}
          label={`Closest chunk (${docTitle(index, best.chunk.docId)})`}
        />
      )}
      <VectorLegend />
      <p>
        Compare the two grids: where the question is strongly positive or negative, the best chunk
        tends to be too. Cosine similarity turns that agreement into one score between −1 and 1.
      </p>
      <p className="muted">
        The question is projected with the exact same PCA as the {chunkIndex.chunks.length} chunks,
        so its position on the map is directly comparable.
      </p>
    </>
  );
}

/* 6 ─ Retrieve */
export function RetrievePanel(props: PanelProps) {
  const { result, k, onK, index, onFocus, onSelect, focusId } = props;
  const shown = result.ranked.slice(0, Math.max(k + 3, 6));
  const maxScore = Math.max(result.ranked[0]?.score ?? 1, 0.01);
  const weak = (result.top[0]?.score ?? 0) < NOT_FOUND_THRESHOLD;
  return (
    <>
      <p className="lede">
        The system scores every chunk with cosine similarity to the question and keeps the best{" "}
        <i>k</i>. Those chunks are the only text the answer can use.
      </p>
      <label className="slider">
        <span>
          Keep the top <b>{k}</b> {k === 1 ? "chunk" : "chunks"}
        </span>
        <input
          type="range"
          min={1}
          max={8}
          value={k}
          onChange={(e) => onK(Number(e.target.value))}
        />
      </label>
      {weak && (
        <p className="callout">
          Even the best match scores below {NOT_FOUND_THRESHOLD}. Nothing in the documents is really
          about this question, so a careful system should say it does not know.
        </p>
      )}
      <ol className="rank-list">
        {shown.map((m) => {
          const inTop = m.rank <= k;
          const mapRank = result.mapRank.get(m.chunk.id) ?? 0;
          const misleading = Math.abs(mapRank - m.rank) >= 4;
          return (
            <li
              key={m.chunk.id}
              className={`${inTop ? "is-in" : "is-out"} ${focusId === m.chunk.id ? "is-focus" : ""}`}
            >
              <button
                type="button"
                onMouseEnter={() => onFocus(m.chunk.id)}
                onMouseLeave={() => onFocus(null)}
                onClick={() => onSelect(m.chunk.id)}
              >
                <span className="rank">{m.rank}</span>
                <span className="rank-body">
                  <span className="rank-meta">
                    <span
                      className="dot-swatch"
                      style={{ background: topicColor(m.chunk.docId) }}
                    />
                    {docTitle(index, m.chunk.docId)}, chunk {m.chunk.index + 1}
                    {misleading && <span className="flag">#{mapRank} by map distance</span>}
                  </span>
                  <span className="rank-text">{m.chunk.text}</span>
                  <span className="bar" aria-hidden="true">
                    <span style={{ width: `${Math.max(0, m.score / maxScore) * 100}%` }} />
                  </span>
                </span>
                <span className="score">{m.score.toFixed(3)}</span>
              </button>
              {m.rank === k && shown.length > k && <div className="cutoff">cutoff: k = {k}</div>}
            </li>
          );
        })}
      </ol>
      <p className="muted">
        A flag shows where the flat map disagrees with the true ranking. The ring on the map passes
        through the farthest kept chunk, so any unkept dot inside it is closer on the map than in
        reality.
      </p>
    </>
  );
}

/* 7 ─ Answer */
export function AnswerPanel(props: PanelProps) {
  const { result, question, index, onFocus, focusId } = props;
  const promptText = promptToText(result.prompt);
  const [showPrompt, setShowPrompt] = useState(false);
  const { answer } = result;
  const citedIds = new Set(answer.parts.map((p) => p.chunkId));

  return (
    <>
      <p className="lede">
        The kept chunks are numbered and placed in a prompt with your question. A language model
        reads that prompt and writes an answer that cites the numbers.
      </p>

      <section className="answer" aria-live="polite">
        <h3 className="answer-q">{question}</h3>
        {answer.found ? (
          <p className="answer-text">
            {answer.parts.map((p, i) => (
              <Fragment key={p.sentenceId}>
                {p.text}{" "}
                {/* One citation covers a context sentence and the sentence it introduces. */}
                {answer.parts[i + 1]?.citation === p.citation && p.context ? null : (
                  <button
                    type="button"
                    className={`cite ${focusId === p.chunkId ? "is-focus" : ""}`}
                    onMouseEnter={() => onFocus(p.chunkId)}
                    onMouseLeave={() => onFocus(null)}
                    onFocus={() => onFocus(p.chunkId)}
                    onBlur={() => onFocus(null)}
                    aria-label={`Source ${p.citation}`}
                  >
                    {p.citation}
                  </button>
                )}{" "}
              </Fragment>
            ))}
          </p>
        ) : (
          <p className="answer-text">
            The documents do not answer this question. The closest passages are about other topics,
            so the system declines instead of guessing.
          </p>
        )}
        <p className="answer-note">
          Built from the retrieved sentences, without a language model. It picks the sentences most
          similar to your question and keeps the source number of the chunk each came from. A real
          system would ask a language model to write the answer, citing the same sources.
        </p>
      </section>

      <h3 className="sub">Sources</h3>
      <ol className="source-list">
        {result.top.map((m, i) => (
          <li
            key={m.chunk.id}
            className={`${citedIds.has(m.chunk.id) ? "is-cited" : ""} ${focusId === m.chunk.id ? "is-focus" : ""}`}
            onMouseEnter={() => onFocus(m.chunk.id)}
            onMouseLeave={() => onFocus(null)}
          >
            <span className="cite as-label">{i + 1}</span>
            <div>
              <div className="rank-meta">
                <span className="dot-swatch" style={{ background: topicColor(m.chunk.docId) }} />
                {docTitle(index, m.chunk.docId)}
                <span className="score">{m.score.toFixed(3)}</span>
                {!citedIds.has(m.chunk.id) && <span className="muted">retrieved, not cited</span>}
              </div>
              <p>{m.chunk.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="prompt-head">
        <h3 className="sub">The prompt</h3>
        <span className="muted">about {estimateTokens(promptText).toLocaleString()} tokens</span>
        <button
          type="button"
          className="ghost-btn"
          onClick={() => setShowPrompt((s) => !s)}
          aria-expanded={showPrompt}
        >
          {showPrompt ? "Hide prompt" : "Show prompt"}
        </button>
      </div>
      {showPrompt && (
        <pre className="prompt">
          {result.prompt.map((s, i) => (
            <span
              key={i}
              className={`prompt-${s.kind} ${s.chunkId && s.chunkId === focusId ? "is-focus" : ""}`}
              onMouseEnter={() => s.chunkId && onFocus(s.chunkId)}
              onMouseLeave={() => onFocus(null)}
            >
              <b>{s.label}:</b>
              {"\n"}
              {s.text}
              {"\n\n"}
            </span>
          ))}
        </pre>
      )}
    </>
  );
}

export const PANELS = [
  DocumentsPanel,
  ChunksPanel,
  EmbedPanel,
  MapPanel,
  QueryPanel,
  RetrievePanel,
  AnswerPanel,
];
