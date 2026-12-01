export const STAGES = [
  { id: "documents", title: "Documents", hint: "The knowledge base" },
  { id: "chunks", title: "Chunks", hint: "Split into passages" },
  { id: "embed", title: "Embeddings", hint: "Text becomes numbers" },
  { id: "map", title: "Meaning map", hint: "384 dimensions in 2D" },
  { id: "query", title: "Question", hint: "Placed on the map" },
  { id: "retrieve", title: "Top matches", hint: "Nearest by cosine" },
  { id: "answer", title: "Cited answer", hint: "Prompt and response" },
] as const;

export type StageId = (typeof STAGES)[number]["id"];

export const stageIndex = (id: StageId) => STAGES.findIndex((s) => s.id === id);
