import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EmbeddingMap } from "./components/EmbeddingMap";
import { QuestionBar } from "./components/QuestionBar";
import { PANELS, type PanelProps } from "./components/StagePanels";
import { Stepper } from "./components/Stepper";
import { runPipeline } from "./rag/pipeline";
import type { ChunkPresetId, PresetQuestion, RagIndex, Vector } from "./rag/types";
import { useEmbedder } from "./rag/useEmbedder";
import { STAGES } from "./stages";

interface Question {
  text: string;
  vector: Vector;
}

const PLAY_MS = 3200;
const QUERY_STAGE = 4;

export default function App() {
  const [index, setIndex] = useState<RagIndex | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    import("./data/index.json")
      .then((m) => setIndex(m.default as unknown as RagIndex))
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (loadError) {
    return (
      <div className="boot" role="alert">
        The document index could not load ({loadError}). Reload the page to try again.
      </div>
    );
  }
  if (!index) return <div className="boot">Loading the document index…</div>;
  return <Lesson index={index} />;
}

function Lesson({ index }: { index: RagIndex }) {
  const [chunkSize, setChunkSize] = useState<ChunkPresetId>("medium");
  const [question, setQuestion] = useState<Question>(index.questions[0]);
  const [k, setK] = useState(4);
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [hiddenDocs, setHiddenDocs] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const { embed, status } = useEmbedder();
  const panelRef = useRef<HTMLElement>(null);

  const chunkIndex = index.indexes[chunkSize];
  const result = useMemo(
    () => runPipeline(index, chunkIndex, question.text, question.vector, k),
    [index, chunkIndex, question, k],
  );
  const selected =
    selectedId && chunkIndex.chunks.some((c) => c.id === selectedId)
      ? selectedId
      : (result.top[0]?.chunk.id ?? chunkIndex.chunks[0].id);

  useEffect(() => {
    if (!playing) return;
    if (stage >= STAGES.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStage((s) => s + 1), PLAY_MS);
    return () => window.clearTimeout(timer);
  }, [playing, stage]);

  const goTo = useCallback((i: number) => {
    setPlaying(false);
    setStage(Math.max(0, Math.min(STAGES.length - 1, i)));
    panelRef.current?.scrollTo({ top: 0 });
  }, []);

  const changeQuestion = (q: Question) => {
    setQuestion(q);
    setAskError(null);
    setSelectedId(null);
    if (stage < QUERY_STAGE) goTo(QUERY_STAGE);
  };

  const ask = async (text: string) => {
    setBusy(true);
    setAskError(null);
    try {
      const vector = await embed(text);
      changeQuestion({ text, vector });
    } catch (e) {
      setAskError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const selectChunk = (id: string) => {
    setSelectedId(id);
    if (stage < 2) goTo(2);
  };

  const toggleDoc = (docId: string) =>
    setHiddenDocs((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else if (next.size < index.docs.length - 1) next.add(docId);
      return next;
    });

  const panelProps: PanelProps = {
    index,
    chunkIndex,
    chunkSize,
    onChunkSize: (id) => {
      setChunkSize(id);
      setSelectedId(null);
    },
    question: question.text,
    queryVector: question.vector,
    result,
    k,
    onK: setK,
    selectedId: selected,
    focusId,
    onSelect: selectChunk,
    onFocus: setFocusId,
  };
  const Panel = PANELS[stage];
  const current = STAGES[stage];

  return (
    <div className="app">
      <header className="masthead">
        <h1>Where answers come from</h1>
        <p>
          Follow one question through retrieval-augmented generation (RAG): split documents into
          chunks, turn them into vectors, find the closest passages, and answer with citations.
          Every number here is computed by a real embedding model.
        </p>
      </header>

      <QuestionBar
        presets={index.questions as PresetQuestion[]}
        current={question.text}
        status={status}
        busy={busy}
        onPreset={(p) => changeQuestion(p)}
        onAsk={ask}
      />
      {askError && (
        <p className="ask-error" role="alert">
          That question could not be embedded: {askError}
        </p>
      )}

      <Stepper
        stage={stage}
        playing={playing}
        onStage={goTo}
        onPlay={() => {
          if (playing) setPlaying(false);
          else {
            if (stage >= STAGES.length - 1) setStage(0);
            setPlaying(true);
          }
        }}
      />

      <main className="workspace">
        <section className="map-pane" aria-label="Meaning map">
          <EmbeddingMap
            docs={index.docs}
            chunks={chunkIndex.chunks}
            explained={chunkIndex.pca.explained}
            stage={stage}
            queryXy={result.queryXy}
            queryKey={`${question.text}|${chunkSize}`}
            top={result.top}
            mapRank={result.mapRank}
            citations={result.citations}
            focusId={focusId}
            selectedId={stage >= 2 && stage <= 3 ? selected : null}
            hiddenDocs={hiddenDocs}
            onFocus={setFocusId}
            onSelect={selectChunk}
            onToggleDoc={toggleDoc}
          />
        </section>

        <section className="panel" ref={panelRef} aria-labelledby="stage-title">
          <div className="panel-head">
            <span className="panel-step">
              Step {stage + 1} of {STAGES.length}
            </span>
            <h2 id="stage-title">{current.title}</h2>
          </div>
          <div className="panel-body" key={`${current.id}`}>
            <Panel {...panelProps} />
          </div>
          <div className="panel-nav">
            <button
              type="button"
              className="ghost-btn"
              onClick={() => goTo(stage - 1)}
              disabled={stage === 0}
            >
              Back
            </button>
            {stage < STAGES.length - 1 ? (
              <button type="button" className="primary-btn" onClick={() => goTo(stage + 1)}>
                Next: {STAGES[stage + 1].title}
              </button>
            ) : (
              <button type="button" className="primary-btn" onClick={() => goTo(0)}>
                Start over
              </button>
            )}
          </div>
        </section>
      </main>

      <footer className="footer">
        <p>
          Embeddings: <code>{index.model}</code>, {index.dim} numbers per text, computed at build
          time for the documents and on your device for your own questions. Map: PCA. Similarity:
          cosine. The answer is extractive; no language model is called and nothing leaves your
          browser.
        </p>
      </footer>
    </div>
  );
}
