import { describe, expect, it } from "vitest";
import {
  deckPackFingerprint,
  validateGroupCheckpoint,
  type GroupCheckpoint,
} from "@/core/groupCheckpoint";
import type { StorageRoot, WordItem } from "@/core/types";

const words: WordItem[] = [
  {
    id: "w1",
    deckId: "challenge_100",
    word: "a",
    syllables: ["a"],
    stressIndex: 0,
    ipa: "/a/",
    meaning: "x",
    distractors: ["b", "c", "d"],
    mnemonic: "",
    thresholdMs: 2800,
  },
];

function minimalRoot(deckId: string): StorageRoot {
  return {
    schemaVersion: 1,
    progressUpdatedAt: 100,
    settingsUpdatedAt: 100,
    deviceId: "d",
    progress: [],
    settings: {
      deckId,
      groupSize: 10,
      pauseMs: 1500,
      playRepeat: 2,
      showIpa: true,
      showMeaning: true,
      phoneticsPassed: false,
      phoneticSystem: "us",
      randomAccent: false,
    },
  };
}

function baseCheckpoint(): GroupCheckpoint {
  return {
    version: 1,
    savedAt: Date.now(),
    phase: "list",
    progressUpdatedAt: 100,
    settingsUpdatedAt: 100,
    deckPackFingerprint: deckPackFingerprint(words),
    activeGroup: { deckId: "challenge_100", mode: "all", wordIds: ["w1"] },
  };
}

describe("groupCheckpoint", () => {
  it("rejects deck mismatch", () => {
    const root = minimalRoot("other");
    const v = validateGroupCheckpoint({
      cp: baseCheckpoint(),
      root,
      words,
    });
    expect(v.ok).toBe(false);
  });

  it("accepts valid checkpoint", () => {
    const root = minimalRoot("challenge_100");
    const v = validateGroupCheckpoint({
      cp: baseCheckpoint(),
      root,
      words,
    });
    expect(v.ok).toBe(true);
  });
});