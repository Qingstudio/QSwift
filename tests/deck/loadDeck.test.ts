import { describe, expect, it } from "vitest";
import { calcThresholdMs } from "../../src/core/threshold";
import { isDeckAvailable, listDecks, loadDeck } from "../../src/adapters/deck/loadDeck";

describe("loadDeck adapter", () => {
  it("lists five decks with all syllabus packs available", () => {
    const decks = listDecks();
    expect(decks).toHaveLength(5);
    expect(decks.map((d) => d.id)).toEqual([
      "cet4_core",
      "cet4_full",
      "cet6_inc",
      "cet6_full",
      "challenge_100",
    ]);
    for (const d of decks) {
      expect(d.available).toBe(true);
    }
  });

  it("loads challenge_100 with 100 words and baked thresholds", async () => {
    const pack = await loadDeck("challenge_100");
    expect(pack.meta.totalCount).toBe(100);
    expect(pack.words).toHaveLength(100);
    expect(pack.words[0].id).toBe("c100_0001");
    expect(pack.words[99].id).toBe("c100_0100");
    for (const w of pack.words) {
      expect(w.deckId).toBe("challenge_100");
      expect(w.thresholdMs).toBe(calcThresholdMs(w.word));
      expect(w.distractors).toHaveLength(3);
      expect((w as { audioFile?: string }).audioFile).toMatch(/^c100_\d{4}_[a-f0-9]{6}\.mp3$/);
    }
  });

  it("loads cet4_core, cet4_full, cet6_inc (incremental), and cet6_full with sparse-ready shape", async () => {
    const cases = [
      { id: "cet4_core", totalCount: 1800 },
      { id: "cet4_full", totalCount: 4539 },
      { id: "cet6_inc", totalCount: 2117 },
      { id: "cet6_full", totalCount: 6656 },
    ] as const;

    for (const c of cases) {
      const pack = await loadDeck(c.id);
      expect(pack.meta.id).toBe(c.id);
      expect(pack.meta.totalCount).toBe(c.totalCount);
      expect(pack.meta.isBuiltinOffline).toBe(false);
      expect(pack.words.length).toBe(pack.meta.totalCount);
      // 词目 ID 统一为规范化单词（跨词包同词继承进度）
      expect(typeof pack.words[0].id).toBe("string");
      expect(pack.words[0].id.length).toBeGreaterThan(0);
      expect(pack.words[0].deckId).toBe(c.id);
      expect(pack.words[0].thresholdMs).toBe(calcThresholdMs(pack.words[0].word));
      expect(pack.words[0].distractors).toHaveLength(3);
    }
  });

  it("rejects unknown or unavailable decks", async () => {
    await expect(loadDeck("unknown_deck")).rejects.toThrow("DECK_NOT_AVAILABLE");
    expect(isDeckAvailable("unknown_deck")).toBe(false);
  });
});
