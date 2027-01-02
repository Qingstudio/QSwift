import { describe, expect, it } from "vitest";
import { createDefaultStorageRoot } from "../../src/core/storage";
import {
  findProgressForWord,
  migrateProgressToLemmaKeys,
  normalizeLemma,
  progressKeyForWord,
} from "../../src/core/storage";
import { loadDeck } from "../../src/adapters/deck/loadDeck";
import { migrateLemmaProgress } from "../../src/adapters/storage/migrateLemmaProgress";
import type { StorageRoot, WordProgress } from "../../src/core/types";
import { progressEntry } from "./helpers";

function withProgress(root: StorageRoot, entries: WordProgress[]): StorageRoot {
  return { ...root, progress: entries };
}

describe("全局词目索引：跨词包进度继承", () => {
  it("规范化词目忽略大小写与首尾空白", () => {
    expect(normalizeLemma("  Address ")).toBe("address");
    expect(progressKeyForWord({ word: "Abandon", lemma: "Abandon" })).toBe("abandon");
    expect(progressKeyForWord({ word: "Abandon" })).toBe("abandon");
  });

  it("CET-4 核心高频学过的词，切到 CET-4 全量与 CET-6 增量后自动继承", async () => {
    const [core, full, inc, cet6Full] = await Promise.all([
      loadDeck("cet4_core"),
      loadDeck("cet4_full"),
      loadDeck("cet6_inc"),
      loadDeck("cet6_full"),
    ]);

    const coreWord = core.words[0];
    const fullTwin = full.words.find((w) => w.word === coreWord.word);
    const fullWord = full.words[0];
    const cet6FullTwin = cet6Full.words.find((w) => w.word === fullWord.word);

    expect(fullTwin).toBeDefined();
    expect(cet6FullTwin).toBeDefined();

    // 进度按规范化词目（= wordId = lemma）存储，不绑定单一词包
    const root = createDefaultStorageRoot("dev-1", 1000);
    const seeded = withProgress(root, [
      progressEntry(coreWord.id, { pool: 1, validHits: 2, isStarred: true }),
    ]);

    expect(findProgressForWord(seeded.progress, fullTwin!)?.pool).toBe(1);
    expect(findProgressForWord(seeded.progress, fullTwin!)?.isStarred).toBe(true);
    expect(findProgressForWord(seeded.progress, cet6FullTwin!)?.pool).toBe(1);

    // 增量包与四级全量零交集：同词不会重复出现在 before/after 两个包中
    const shared = new Set(full.words.map((w) => w.word));
    expect(inc.words.some((w) => shared.has(w.word))).toBe(false);
  });

  it("旧版词包 ID（c4_0001 等）迁移为规范化词目并合并重复项", () => {
    const root = createDefaultStorageRoot("dev-1", 1000);
    const seeded = withProgress(root, [
      progressEntry("c4_0001", { pool: 1, validHits: 2, lastValidHitAt: 100 }),
      progressEntry("be", { pool: 2, validHits: 1, lastValidHitAt: 500, isStarred: true }),
      progressEntry("c6f_0002", { pool: 3, validHits: 0 }),
    ]);

    const { root: migrated, changed } = migrateProgressToLemmaKeys(seeded, {
      c4_0001: "be",
      c6f_0002: "of",
    });
    expect(changed).toBe(true);
    const be = migrated.progress.find((p) => p.wordId === "be");
    expect(be).toBeDefined();
    expect(be?.pool).toBe(1);
    expect(be?.validHits).toBe(2);
    expect(be?.isStarred).toBe(true);
    expect(be?.lastValidHitAt).toBe(500);
    expect(migrated.progress.some((p) => p.wordId === "c4_0001")).toBe(false);
    expect(migrated.progress.find((p) => p.wordId === "of")?.pool).toBe(3);
  });

  it("启动迁移把旧 deckId cet6_core 映射到 cet6_inc 且保持幂等", () => {
    const root = createDefaultStorageRoot("dev-1", 1000);
    const legacy: StorageRoot = {
      ...root,
      settings: { ...root.settings, deckId: "cet6_core" },
      progress: [progressEntry("c6_0001", { pool: 2, validHits: 1 })],
    };
    const first = migrateLemmaProgress(legacy);
    expect(first.changed).toBe(true);
    expect(first.root.settings.deckId).toBe("cet6_inc");
    expect(first.root.progress.find((p) => p.wordId === "what")?.pool).toBe(2);

    const second = migrateLemmaProgress(first.root);
    expect(second.changed).toBe(false);
    expect(second.root).toBe(first.root);
  });
});
