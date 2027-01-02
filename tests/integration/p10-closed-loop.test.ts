import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { exportStorageJson, importStorageJson } from "../../src/core/backup";
import { getProgressEntry } from "../../src/core/progress";
import { applyProgressChange } from "../../src/core/storage";
import { judgeAnswer } from "../../src/core/quiz";
import { scheduleGroup } from "../../src/core/scheduler";
import { swipeMaster } from "../../src/core/session";
import { createDefaultStorageRoot } from "../../src/core/storage";
import { updateSettings } from "../../src/core/settings";
import type { DeckPack } from "../../src/adapters/deck/types";
import type { WordItem } from "../../src/core/types";

const PACK_PATH = join(
  process.cwd(),
  "static/data/pack_challenge_100.json"
);
const pack = JSON.parse(readFileSync(PACK_PATH, "utf8")) as DeckPack;
const words = pack.words;

function memoryIO() {
  const bag = new Map<string, string>();
  return {
    get: (k: string) => bag.get(k),
    set: (k: string, v: string) => {
      bag.set(k, v);
    },
    remove: (k: string) => {
      bag.delete(k);
    },
  };
}

describe("P10 闭环 · 引擎与数据", () => {
  it("冷启动调度 10 词（默认 settings）", () => {
    const root = createDefaultStorageRoot("dev-p10", 1_000);
    const { wordIds } = scheduleGroup({
      words,
      progress: root.progress,
      mode: "all",
      groupSize: 10,
      now: 1_000,
    });
    expect(wordIds).toHaveLength(10);
    expect(new Set(wordIds).size).toBe(10);
  });

  it("稀疏存储：只学 3 词时 progress 长度约 3", () => {
    let root = createDefaultStorageRoot("dev-p10", 2_000);
    const trio = words.slice(0, 3);
    const now = 2_000;
    for (const w of trio) {
      root = applyProgressChange(
        root,
        w.id,
        () => ({
          wordId: w.id,
          pool: 2,
          validHits: 1,
          lastValidHitAt: now,
          isStarred: false,
          isMasteredManual: false,
          reviewCount: 1,
          updatedAt: now,
          deviceId: root.deviceId,
        }),
        now
      );
    }
    expect(root.progress.length).toBe(3);
    expect(root.progress.length).toBeLessThan(20);
  });

  it("左滑掌握后组内仍 10 词", () => {
    let root = createDefaultStorageRoot("dev-p10", 3_000);
    const group = words.slice(0, 10).map((w) => w.id);
    const swipe = swipeMaster({
      root,
      words: words as WordItem[],
      groupWordIds: group,
      wordId: group[2],
      index: 2,
      mode: "all",
      now: 3_000,
    });
    expect(swipe.groupWordIds).toHaveLength(10);
    const entry = getProgressEntry(swipe.root.progress, group[2]);
    expect(entry?.pool).toBe(1);
    expect(entry?.validHits).toBe(2);
  });

  it("星标词首次答对仍要求会话内重测", () => {
    const w = words[0];
    const before = {
      wordId: w.id,
      pool: 3 as const,
      validHits: 0 as const,
      lastValidHitAt: 0,
      isStarred: true,
      isMasteredManual: false,
      reviewCount: 0,
      updatedAt: 0,
      deviceId: "dev",
    };
    const { result } = judgeAnswer({
      word: w,
      progress: before,
      isCorrect: true,
      elapsedMs: 800,
      usedIpaHint: false,
      isRetest: false,
      isStarred: true,
      starredCorrectCountInSession: 0,
      now: 4_000,
      deviceId: "dev",
    });
    expect(result.requeueInSession).toBe(true);
  });

  it("导出 → 清 progress → 导入恢复掌握量", () => {
    const io = memoryIO();
    const now = 5_000;
    let root = createDefaultStorageRoot("dev-p10", now);
    root = updateSettings(root, { pauseMs: 2200 }, now + 1);
    const word = words[0];
    root = applyProgressChange(
      root,
      word.id,
      () => ({
        wordId: word.id,
        pool: 1,
        validHits: 2,
        lastValidHitAt: now,
        isStarred: false,
        isMasteredManual: false,
        reviewCount: 2,
        updatedAt: now,
        deviceId: root.deviceId,
      }),
      now + 2
    );

    const exported = exportStorageJson(root);
    expect(exported).not.toContain("appPassword");
    expect(exported).not.toContain("webdav");

    const cleared = createDefaultStorageRoot("dev-p10", now + 100);
    expect(cleared.progress).toHaveLength(0);

    const imported = importStorageJson(exported);
    expect(imported.ok).toBe(true);
    if (!imported.ok) {
      return;
    }
    expect(imported.root.progress).toHaveLength(1);
    expect(imported.root.settings.pauseMs).toBe(2200);
    io.set("vocab.progress.v1", exported);
    expect(io.get("vocab.progress.v1")?.includes(word.id)).toBe(true);
  });
});