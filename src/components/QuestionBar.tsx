import { useState } from "react";
import type { PresetQuestion } from "../rag/types";
import type { EmbedderStatus } from "../rag/useEmbedder";

interface Props {
  presets: PresetQuestion[];
  current: string;
  status: EmbedderStatus;
  busy: boolean;
  onPreset: (q: PresetQuestion) => void;
  onAsk: (text: string) => void;
}

export function QuestionBar({ presets, current, status, busy, onPreset, onAsk }: Props) {
  const [draft, setDraft] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const preset = presets.find((p) => p.text.toLowerCase() === text.toLowerCase());
    if (preset) onPreset(preset);
    else onAsk(text);
  };

  return (
    <div className="question-bar">
      <form className="ask" onSubmit={submit}>
        <label htmlFor="q" className="sr-only">
          Ask a question about the documents
        </label>
        <input
          id="q"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask your own question about coffee, sleep, the deep sea, volcanoes or the Moon"
          maxLength={200}
          autoComplete="off"
        />
        <button type="submit" className="primary-btn" disabled={busy || !draft.trim()}>
          {busy ? "Embedding…" : "Ask"}
        </button>
      </form>
      <ModelStatus status={status} />
      <div className="presets" aria-label="Example questions">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            className="chip"
            aria-pressed={p.text === current}
            onClick={() => {
              setDraft("");
              onPreset(p);
            }}
          >
            {p.text}
          </button>
        ))}
      </div>
    </div>
  );
}

function ModelStatus({ status }: { status: EmbedderStatus }) {
  if (status.state === "idle")
    return (
      <p className="model-status muted">
        Example questions are ready now. Your own question loads a 23 MB model once, then runs on
        your device.
      </p>
    );
  if (status.state === "loading")
    return (
      <p className="model-status">
        <span className="progress" aria-hidden="true">
          <span style={{ width: `${Math.round(status.progress * 100)}%` }} />
        </span>
        Loading the embedding model, {Math.round(status.progress * 100)}%
      </p>
    );
  if (status.state === "error")
    return (
      <p className="model-status error" role="alert">
        The model could not load: {status.message}. Try an example question, or reload the page to
        retry.
      </p>
    );
  return (
    <p className="model-status muted">Model loaded. Your questions are embedded on your device.</p>
  );
}
