import { describe, expect, it } from "vitest";
import { buildPrompt, estimateTokens, promptToText } from "./prompt";
import { rankChunks } from "./retrieve";
import { fakeChunk } from "./test-utils";

describe("buildPrompt", () => {
  const top = rankChunks([1, 0], [fakeChunk("moon:0", [1, 0]), fakeChunk("coffee:0", [0.5, 0.5])]);
  const docs = [
    { id: "moon", title: "Our Moon", topic: "The Moon", text: "" },
    { id: "coffee", title: "From Cherry to Cup", topic: "Coffee", text: "" },
  ];

  it("numbers sources in retrieval order and ends with the question", () => {
    const sections = buildPrompt("Why?", top, docs);
    expect(sections.map((s) => s.label)).toEqual([
      "Instructions",
      "[1] Our Moon",
      "[2] From Cherry to Cup",
      "Question",
    ]);
    expect(sections.at(-1)!.text).toBe("Why?");
    expect(promptToText(sections)).toContain("[2] From Cherry to Cup:\ncoffee:0");
  });

  it("estimates about four characters per token", () => {
    expect(estimateTokens("abcdefgh")).toBe(2);
  });
});
