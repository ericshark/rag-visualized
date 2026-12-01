/**
 * Prepare self-hosted runtime assets for in-browser embedding:
 * the model files (public/models) and the ONNX Runtime wasm (public/ort).
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { MODEL_ID } from "../src/rag/model";
import { loadEmbedder, MODEL_DIR } from "./embedder";

const root = path.resolve(import.meta.dirname, "..");
const marker = path.join(MODEL_DIR, MODEL_ID, "onnx/model_quantized.onnx");
if (existsSync(marker)) {
  console.log("Model files present in public/models");
} else {
  console.log(`Downloading ${MODEL_ID} into public/models ...`);
  const embed = await loadEmbedder();
  await embed(["warm up"]);
}

// onnxruntime-web is a dependency of transformers; resolve it from there.
const require = createRequire(require_resolve("@huggingface/transformers"));
const ortDist = path.dirname(require.resolve("onnxruntime-web"));
const ortOut = path.join(root, "public/ort");
mkdirSync(ortOut, { recursive: true });
for (const file of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  const target = path.join(ortOut, file);
  if (!existsSync(target)) copyFileSync(path.join(ortDist, file), target);
}
console.log("ONNX Runtime wasm present in public/ort");

function require_resolve(id: string): string {
  return createRequire(import.meta.url).resolve(id);
}
