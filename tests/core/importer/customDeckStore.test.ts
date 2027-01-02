import { describe, expect, it } from "vitest";
import {
  createCustomDeckId,
  loadCustomDecks,
  upsertCustomDeck,
} from "@/core/importer/customDeckStore";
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

describe("customDeckStore", () => {
  it("创建并读取自定义词单", () => {
    const io = memIo();
    const id = createCustomDeckId(1000);
    upsertCustomDeck(io, {
      id,
      name: "外刊",
      wordIds: ["apple", "banana"],
      createdAt: 1000,
    });
    const decks = loadCustomDecks(io);
    expect(decks).toHaveLength(1);
    expect(decks[0].name).toBe("外刊");
    expect(decks[0].wordIds).toEqual(["apple", "banana"]);
  });
});