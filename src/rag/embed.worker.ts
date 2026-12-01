/// <reference lib="webworker" />
import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";
import { MODEL_DTYPE, MODEL_ID } from "./model";

export type WorkerRequest = { type: "embed"; id: number; text: string };
export type WorkerResponse =
  | { type: "progress"; file: string; loaded: number; total: number }
  | { type: "ready" }
  | { type: "result"; id: number; vector: number[] }
  | { type: "error"; id?: number; message: string };

declare const self: DedicatedWorkerGlobalScope;

const base = new URL(import.meta.env.BASE_URL, self.location.origin).href;
// Load the model and runtime from this site only, never from a third party.
env.allowRemoteModels = false;
env.allowLocalModels = true;
// A path, not a full URL: transformers.js skips its tokenizer check for URLs.
env.localModelPath = `${import.meta.env.BASE_URL}models/`;
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } };
if (onnx.wasm) {
  onnx.wasm.wasmPaths = {
    mjs: `${base}ort/ort-wasm-simd-threaded.mjs`,
    wasm: `${base}ort/ort-wasm-simd-threaded.wasm`,
  };
  onnx.wasm.numThreads = 1;
}

let extractor: Promise<FeatureExtractionPipeline> | undefined;

function post(message: WorkerResponse) {
  self.postMessage(message);
}

function load() {
  extractor ??= pipeline("feature-extraction", MODEL_ID, {
    dtype: MODEL_DTYPE,
    device: "wasm",
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status === "progress" && p.file) {
        post({ type: "progress", file: p.file, loaded: p.loaded ?? 0, total: p.total ?? 0 });
      }
    },
  }).then((e) => {
    post({ type: "ready" });
    return e;
  });
  return extractor;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, text } = event.data;
  try {
    const embed = await load();
    const out = await embed([text], { pooling: "mean", normalize: true });
    post({ type: "result", id, vector: (out.tolist() as number[][])[0] });
  } catch (error) {
    extractor = undefined;
    post({ type: "error", id, message: error instanceof Error ? error.message : String(error) });
  }
};
