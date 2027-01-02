import { describe, expect, it } from "vitest";
import {
  countManualMasteredInDeck,
  countMasteredInDeck,
  countVerifiedMasteredInDeck,
  summaryMilestoneBannerText,
} from "../../src/utils/deckMastered";
import { progressEntry } from "../core/helpers";

describe("deckMastered 双口径", () => {
  const ids = new Set(["a", "b", "c"]);
  const progress = [
    progressEntry("a", { pool: 1, validHits: 2, isMasteredManual: false }),
    progressEntry("b", { pool: 1, validHits: 2, isMasteredManual: true }),
    progressEntry("c", { pool: 2, validHits: 1 }),
  ];

  it("总掌握量含左滑手动标记", () => {
    expect(countMasteredInDeck(progress, ids)).toBe(2);
  });

  it("验收掌握量排除手动标记", () => {
    expect(countVerifiedMasteredInDeck(progress, ids)).toBe(1);
  });

  it("手动标记量只统计 isMasteredManual", () => {
    expect(countManualMasteredInDeck(progress, ids)).toBe(1);
  });

  it("词书集合外的进度不计入", () => {
    expect(countVerifiedMasteredInDeck(progress, new Set(["a"]))).toBe(1);
    expect(countManualMasteredInDeck(progress, new Set(["b"]))).toBe(1);
  });
});

describe("summaryMilestoneBannerText 跨节点判定", () => {
  it("跨过 100 节点时提示", () => {
    expect(summaryMilestoneBannerText(99, 100)).toContain("100");
  });

  it("已在节点之上且本轮未跨节点：不重复提示（修复每组误报）", () => {
    // 全词书口径下 before/after 都在 300 之上，开组不应再弹 300
    expect(summaryMilestoneBannerText(300, 350)).toBeNull();
    expect(summaryMilestoneBannerText(350, 352)).toBeNull();
  });

  it("小集合 before 与全量 after 的错误搭配会误报——锁定正确口径应同为全量", () => {
    // 该用例记录修复后的契约：调用方必须传全词书口径，
    // 若误用本组小集合（before=4）与全量 after=350，纯函数仍会判定跨节点；
    // 修复点在 list.vue/summary.vue 的口径统一，而不是让纯函数猜测口径。
    expect(summaryMilestoneBannerText(4, 350)).toContain("300");
    expect(summaryMilestoneBannerText(300, 350)).toBeNull();
  });
});
