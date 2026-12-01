# Where answers come from

An interactive look at retrieval-augmented generation (RAG). Follow one question through seven steps: five source articles, chunking, embeddings, a 2D meaning map, where the question lands, the top-k matches, and an answer with citations.

![The cited-answer step: the question pin on the meaning map, lines to the top four chunks, and the answer with numbered citations](docs/screenshot.jpg)

## What is real

- **Embeddings** come from [`Xenova/all-MiniLM-L6-v2`](https://huggingface.co/Xenova/all-MiniLM-L6-v2) (384 numbers per text). The articles are embedded at build time. Your own questions are embedded in the browser by the same model, in a web worker. The model and runtime are served from this site, so no text leaves your device.
- **Retrieval** is cosine similarity over the full 384-number vectors.
- **The map** is PCA. The question is projected with the same PCA as the chunks, so its position is comparable. The app flags chunks where the flat map disagrees with the true ranking.
- **The answer** is extractive: it picks the retrieved sentences most similar to the question and keeps their source numbers. No language model is called. The prompt a real system would send to a language model is shown in full.

## Run locally

Use Node.js 24.

```sh
npm install
npm run dev
```

The first `dev` or `build` downloads the model (about 23 MB) into `public/models` and copies the ONNX Runtime wasm into `public/ort`. Both folders are ignored by git.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build the static site into `dist` |
| `npm run build:index` | Re-chunk and re-embed `content/docs/*.md` into `src/data/index.json` |
| `npm run check` | Type-check, lint, unit tests, build |
| `npm run test:e2e` | Playwright tests against the production build (desktop and mobile) |

## Change the documents

Edit or add Markdown files in `content/docs/` (front matter needs `title` and `topic`), add a color for each new document id in `src/topics.ts`, then run `npm run build:index`. Example questions live in `scripts/questions.ts`.

## Layout

- `content/docs/` – the source articles
- `scripts/build-index.ts` – chunk, embed, fit PCA, write the index
- `src/rag/` – chunker, PCA, retrieval, answer and prompt builders, the embedding worker
- `src/components/` – the map, the stage panels, the question bar and the stepper
