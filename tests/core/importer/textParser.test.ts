import { describe, expect, it } from "vitest";
import { buildProgressIndex } from "@/core/progressIndex";
import {
  buildVocabIndex,
  parseImportedText,
  wordIdsForCustomDeck,
} from "@/core/importer/textParser";
import type { WordItem } from "@/core/types";
import { progressEntry } from "../helpers";

function mockWords(entries: Array<[id: string, word: string]>): WordItem[] {
  return entries.map(([id, word]) => ({
    id,
    deckId: "test",
    word,
    syllables: [word],
    stressIndex: 0,
    ipa: "",
    meaning: "",
    distractors: ["a", "b", "c"],
    mnemonic: "",
    thresholdMs: 3000,
  }));
}

describe("parseImportedText", () => {
  const vocabIndex = buildVocabIndex(
    mockWords([
      ["government", "government"],
      ["study", "study"],
      ["run", "run"],
      ["economy", "economy"],
    ])
  );

  it("过滤 URL、停用词并与词库取交集，保持出现顺序去重", () => {
    const text =
      "The government is studying https://example.com economies. Running, studies, government again.";
    const result = parseImportedText({
      text,
      vocabIndex,
      progressMap: buildProgressIndex([]),
      filterStopWords: true,
    });
    expect(result.matchedWordIds).toEqual(["government", "study", "economy", "run"]);
    expect(result.unmatchedTokens).not.toContain("running");
  });

  it("统计 progressMap 中 Pool 1 为已掌握", () => {
    const progressMap = buildProgressIndex([
      progressEntry("government", { pool: 1, validHits: 2 }),
      progressEntry("study", { pool: 3, validHits: 0 }),
    ]);
    const result = parseImportedText({
      text: "government study run",
      vocabIndex,
      progressMap,
    });
    expect(result.alreadyMasteredCount).toBe(1);
    expect(
      wordIdsForCustomDeck(result.matchedWordIds, progressMap, true)
    ).toEqual(["study", "run"]);
  });

  it("关闭停用词过滤时不剔除 the", () => {
    const tinyIndex = buildVocabIndex(mockWords([["the", "the"]]));
    const withStop = parseImportedText({
      text: "the",
      vocabIndex: tinyIndex,
      progressMap: buildProgressIndex([]),
      filterStopWords: true,
    });
    const withoutStop = parseImportedText({
      text: "the",
      vocabIndex: tinyIndex,
      progressMap: buildProgressIndex([]),
      filterStopWords: false,
    });
    expect(withStop.matchedWordIds).toHaveLength(0);
    expect(withoutStop.matchedWordIds).toEqual(["the"]);
  });
});