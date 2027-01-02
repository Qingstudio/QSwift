import { describe, expect, it } from "vitest";
import { createDefaultStorageRoot } from "../../src/core/storage";
import { applyListSwipeUndo, swipeMaster } from "../../src/core/session";
import { makeWords } from "./helpers";

const NOW = 3_000_000_000;

describe("list session", () => {
  it("左滑撤回后组长度不变、补入词回到候补", () => {
    const words = makeWords(20);
    let root = createDefaultStorageRoot("dev", NOW);
    const group = words.slice(0, 10).map((w) => w.id);
    const targetId = group[3];
    const swipe = swipeMaster({
      root,
      words,
      groupWordIds: group,
      wordId: targetId,
      index: 3,
      mode: "all",
      now: NOW,
    });
    expect(swipe.groupWordIds).toHaveLength(10);
    expect(swipe.replenishedWordId).toBeTruthy();

    const undone = applyListSwipeUndo({
      root: swipe.root,
      groupWordIds: swipe.groupWordIds,
      undo: swipe.undo,
      now: NOW + 1000,
    });
    expect(undone.groupWordIds).toHaveLength(10);
    expect(undone.groupWordIds[3]).toBe(targetId);
    expect(undone.groupWordIds).not.toContain(swipe.replenishedWordId);
    // 新词左滑新建的记录在撤回后应彻底删除，不留 pool3/0 墓碑
    expect(undone.root.progress.some((p) => p.wordId === targetId)).toBe(false);
    expect(swipe.undo.existedBefore).toBe(false);
  });

  it("已有进度的词左滑撤回走快照回滚，保留记录", () => {
    const words = makeWords(20);
    let root = createDefaultStorageRoot("dev", NOW);
    const targetId = words[4].id;
    root.progress = [
      {
        wordId: targetId,
        pool: 2,
        validHits: 1,
        lastValidHitAt: NOW - 60_000,
        isStarred: true,
        isMasteredManual: false,
        reviewCount: 3,
        updatedAt: NOW - 60_000,
        deviceId: "dev",
      },
    ];
    const group = words.slice(0, 10).map((w) => w.id);
    const swipe = swipeMaster({
      root,
      words,
      groupWordIds: group,
      wordId: targetId,
      index: 4,
      mode: "all",
      now: NOW + 2000,
    });
    expect(swipe.undo.existedBefore).toBe(true);
    const undone = applyListSwipeUndo({
      root: swipe.root,
      groupWordIds: swipe.groupWordIds,
      undo: swipe.undo,
      now: NOW + 3000,
    });
    const restored = undone.root.progress.find((p) => p.wordId === targetId);
    expect(restored).toBeTruthy();
    expect(restored?.pool).toBe(2);
    expect(restored?.validHits).toBe(1);
    expect(restored?.isStarred).toBe(true);
    expect(restored?.reviewCount).toBe(3);
  });

  it("战报钻取 freezeGroup 不移除词条、不补新词", () => {
    const words = makeWords(20);
    const root = createDefaultStorageRoot("dev", NOW);
    const group = words.slice(0, 10).map((w) => w.id);
    const targetId = group[3];
    const swipe = swipeMaster({
      root,
      words,
      groupWordIds: group,
      wordId: targetId,
      index: 3,
      mode: "all",
      now: NOW,
      freezeGroup: true,
    });
    expect(swipe.groupWordIds).toEqual(group);
    expect(swipe.replenishedWordId).toBeNull();
  });
});