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