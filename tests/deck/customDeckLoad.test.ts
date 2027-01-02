import { describe, expect, it, beforeEach } from "vitest";
import {
  loadDeck,
  listDecks,
  invalidateDeckPackCache,
  setDeckStorageIo,
} from "@/adapters/deck/loadDeck";
import { clearUnionVocabCache } from "@/adapters/deck/vocabUnion";
import { upsertCustomDeck } from "@/core/importer/customDeckStore";
import type { StorageIO } from "@/core/storage";

function memIo(): StorageIO {
  const bag: Record<string, string> = {};
  return {
    get: (k) => bag[k] ?? null,
    set: (k, v) => {
      bag[k] = v;
    },
  };
}

describe("custom deck load", () => {
  const io = memIo();
  setDeckStorageIo(io);

  beforeEach(() => {
    invalidateDeckPackCache();
    clearUnionVocabCache();
  });

  it("从并集词库组装自定义词单", async () => {
    const core = await loadDeck("challenge_100");
    const sampleIds = core.words.slice(0, 5).map((w) => w.id);
    const deckId = "custom_test_reading";
    upsertCustomDeck(io, {
      id: deckId,
      name: "精读片段",
      wordIds: sampleIds,
      createdAt: Date.now(),
    });
    expect(listDecks(io).some((d) => d.id === deckId)).toBe(true);
    const pack = await loadDeck(deckId);
    expect(pack.meta.name).toBe("精读片段");
    expect(pack.words).toHaveLength(sampleIds.length);
    expect(pack.words[0].deckId).toBe(deckId);
  });
});