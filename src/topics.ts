/** One map color per document. Chosen to stay distinct from the question color. */
export const TOPIC_COLORS: Record<string, string> = {
  coffee: "#8a5a2e",
  sleep: "#4a4fa3",
  "deep-sea": "#0e7a87",
  volcanoes: "#c4532b",
  moon: "#5f6f86",
};

export const topicColor = (docId: string) => TOPIC_COLORS[docId] ?? "#5f6f86";
