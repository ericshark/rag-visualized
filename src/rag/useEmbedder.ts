import { useCallback, useEffect, useRef, useState } from "react";
import type { WorkerRequest, WorkerResponse } from "./embed.worker";
import type { Vector } from "./types";

export type EmbedderStatus =
  | { state: "idle" }
  | { state: "loading"; progress: number }
  | { state: "ready" }
  | { state: "error"; message: string };

/**
 * Lazily starts a worker that runs the embedding model in the browser.
 * Nothing is downloaded until the first custom question.
 */
export function useEmbedder() {
  const workerRef = useRef<Worker | null>(null);
  const pending = useRef(
    new Map<number, { resolve: (v: Vector) => void; reject: (e: Error) => void }>(),
  );
  const files = useRef(new Map<string, { loaded: number; total: number }>());
  const nextId = useRef(1);
  const [status, setStatus] = useState<EmbedderStatus>({ state: "idle" });

  useEffect(() => () => workerRef.current?.terminate(), []);

  const getWorker = useCallback(() => {
    if (workerRef.current) return workerRef.current;
    const worker = new Worker(new URL("./embed.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === "progress") {
        files.current.set(msg.file, { loaded: msg.loaded, total: msg.total });
        let loaded = 0;
        let total = 0;
        for (const f of files.current.values()) {
          loaded += f.loaded;
          total += f.total;
        }
        setStatus({ state: "loading", progress: total ? loaded / total : 0 });
      } else if (msg.type === "ready") {
        setStatus({ state: "ready" });
      } else if (msg.type === "result") {
        pending.current.get(msg.id)?.resolve(msg.vector);
        pending.current.delete(msg.id);
      } else if (msg.type === "error") {
        setStatus({ state: "error", message: msg.message });
        if (msg.id !== undefined) {
          pending.current.get(msg.id)?.reject(new Error(msg.message));
          pending.current.delete(msg.id);
        }
      }
    };
    workerRef.current = worker;
    return worker;
  }, []);

  const embed = useCallback(
    (text: string) =>
      new Promise<Vector>((resolve, reject) => {
        const id = nextId.current++;
        pending.current.set(id, { resolve, reject });
        setStatus((s) => (s.state === "ready" ? s : { state: "loading", progress: 0 }));
        const request: WorkerRequest = { type: "embed", id, text };
        getWorker().postMessage(request);
      }),
    [getWorker],
  );

  return { embed, status };
}
