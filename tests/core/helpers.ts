import type { WordItem, WordProgress } from "../../src/core/types";
import { calcThresholdMs } from "../../src/core/threshold";

export function makeWord(id: string, word = "hello"): WordItem {
  return {
    id,
    deckId: "challenge_100",
    word,
    syllables: [word],
    stressIndex: 0,
    ipa: "/həˈloʊ/",
    meaning: "int. 你好",
    distractors: ["int. 再见", "int. 谢谢", "int. 抱歉"],
    mnemonic: "象形记忆",
    thresholdMs: calcThresholdMs(word),
  };
}

export function makeWords(count: number): WordItem[] {
  return Array.from({ length: count }, (_, i) =>
    makeWord(`w${String(i).padStart(3, "0")}`, `word${i}`)
  );
}

export function progressEntry(
  wordId: string,
  partial: Partial<WordProgress> & Pick<WordProgress, "pool" | "validHits">
): WordProgress {
  return {
    wordId,
    lastValidHitAt: 0,
    isStarred: false,
    isMasteredManual: false,
    reviewCount: 0,
    updatedAt: 0,
    deviceId: "device-test",
    ...partial,
  };
}