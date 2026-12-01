import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";
import path from "node:path";
import { MODEL_DTYPE, MODEL_ID } from "../src/rag/model";

/**
 * Model files are cached in public/models so the browser can load the exact
 * same files from this site, with no third-party request at runtime.
 */
export const MODEL_DIR = path.resolve(import.meta.dirname, "../public/models");

export async function loadEmbedder(): Promise<(texts: string[]) => Promise<number[][]>> {
  env.cacheDir = MODEL_DIR;
  const extractor: FeatureExtractionPipeline = await pipeline("feature-extraction", MODEL_ID, {
    dtype: MODEL_DTYPE,
  });
  return async (texts) => {
    const out = await extractor(texts, { pooling: "mean", normalize: true });
    return out.tolist() as number[][];
  };
}
