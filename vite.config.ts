import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";

/**
 * onnxruntime-web references its own wasm file, so Vite copies it into the
 * build. The worker loads the self-hosted copy in public/ort instead, so drop
 * the unused duplicate.
 */
function dropUnusedOrtWasm(): Plugin {
  return {
    name: "drop-unused-ort-wasm",
    generateBundle(_, bundle) {
      for (const name of Object.keys(bundle)) {
        if (/ort-wasm.*\.wasm$/.test(name)) delete bundle[name];
      }
    },
  };
}

export default defineConfig({
  plugins: [react()],
  worker: { format: "es", plugins: () => [dropUnusedOrtWasm()] },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
});
