import { describe, expect, it } from "vitest";
import {
  calcRankState,
  computeVocabularyOverview,
  getRankTier,
  RANK_TIERS,
  type DeckWordSource,
} from "../../src/utils/rankCalculator";
import {
  deckProgressPercent,
  deckProgressTicks,
} from "../../src/utils/deckMastered";
import { composeLeaderboard } from "../../src/adapters/leaderboard/compose";
import { makeWord, progressEntry } from "../core/helpers";

describe("deckProgressTicks / deckProgressPercent", () => {
  it("按词库实际词量生成五分位刻度", () => {
    expect(deckProgressTicks(100)).toEqual([0, 25, 50, 75, 100]);
    expect(deckProgressTicks(4539)).toEqual([0, 1135, 2270, 3404, 4539]);
    expect(deckProgressTicks(1800)).toEqual([0, 450, 900, 1350, 1800]);
    expect(deckProgressTicks(0)).toEqual([0, 0, 0, 0, 0]);
  });

  it("进度百分比按 mastered / total 计算并封顶 100", () => {
    expect(deckProgressPercent(60, 4539)).toBeCloseTo((60 / 4539) * 100, 6);
    expect(deckProgressPercent(65, 100)).toBe(65);
    expect(deckProgressPercent(120, 100)).toBe(100);
    expect(deckProgressPercent(5, 0)).toBe(0);
  });
});

describe("rankCalculator tiers", () => {
  it("七个段位阈值区间正确", () => {
    expect(RANK_TIERS.map((tier) => tier.name)).toEqual([
      "倔强青铜",
      "秩序白银",
      "荣耀黄金",
      "尊贵铂金",
      "永恒钻石",
      "至尊星耀",
      "最强王者",
    ]);
    expect(getRankTier(0).name).toBe("倔强青铜");
    expect(getRankTier(99).name).toBe("倔强青铜");
    expect(getRankTier(100).name).toBe("秩序白银");
    expect(getRankTier(299).name).toBe("秩序白银");
    expect(getRankTier(300).name).toBe("荣耀黄金");
    expect(getRankTier(599).name).toBe("荣耀黄金");
    expect(getRankTier(600).name).toBe("尊贵铂金");
    expect(getRankTier(1199).name).toBe("尊贵铂金");
    expect(getRankTier(1200).name).toBe("永恒钻石");
    expect(getRankTier(2499).name).toBe("永恒钻石");
    expect(getRankTier(2500).name).toBe("至尊星耀");
    expect(getRankTier(4499).name).toBe("至尊星耀");
    expect(getRankTier(4500).name).toBe("最强王者");
    expect(getRankTier(99999).name).toBe("最强王者");
  });

  it("65 词：倔强青铜 6 星，距下一星 5 词，距秩序白银 35 词", () => {
    const state = calcRankState(65);
    expect(state.label).toBe("倔强青铜 · 6星");
    expect(state.stars).toBe(6);
    expect(state.wordsToNextStar).toBe(5);
    expect(state.starProgressPercent).toBe(50);
    expect(state.nextTier?.name).toBe("秩序白银");
    expect(state.wordsToNextTier).toBe(35);
    expect(state.isTopTier).toBe(false);
  });

  it("整十词进入新段位时从 0 星重新起算", () => {
    const state = calcRankState(100);
    expect(state.tier.name).toBe("秩序白银");
    expect(state.stars).toBe(0);
    expect(state.wordsToNextStar).toBe(10);
    expect(state.wordsToNextTier).toBe(200);
    expect(state.starProgressPercent).toBe(0);
  });

  it("最强王者为最高段位，无下一段位", () => {
    const state = calcRankState(4512);
    expect(state.label).toBe("最强王者 · 1星");
    expect(state.isTopTier).toBe(true);
    expect(state.nextTier).toBeNull();
    expect(state.wordsToNextTier).toBeNull();
    expect(state.wordsToNextStar).toBe(8);
  });
});

describe("computeVocabularyOverview", () => {
  const decks: DeckWordSource[] = [
    {
      deckId: "cet4_core",
      name: "CET-4 核心高频",
      words: [
        { ...makeWord("apple", "apple"), lemma: "apple" },
        { ...makeWord("book", "book"), lemma: "book" },
        { ...makeWord("cat", "cat"), lemma: "cat" },
      ],
    },
    {
      deckId: "cet6_full",
      name: "CET-6 完整词库",
      words: [
        { ...makeWord("apple", "apple"), lemma: "apple" },
        { ...makeWord("dog", "dog"), lemma: "dog" },
      ],
    },
    {
      deckId: "challenge_100",
      name: "100词闪电挑战包",
      words: [
        { ...makeWord("c100_0001", "apple") },
        { ...makeWord("c100_0002", "cat") },
      ],
    },
  ];

  it("跨词库按词目去重，只统计 pool===1", () => {
    const progress = [
      progressEntry("apple", { pool: 1, validHits: 2 }),
      progressEntry("book", { pool: 1, validHits: 2 }),
      progressEntry("cat", { pool: 2, validHits: 1 }),
      progressEntry("dog", { pool: 3, validHits: 0 }),
    ];
    const overview = computeVocabularyOverview(progress, decks);
    // apple + book 去重后 2 个；cat 未掌握；dog 未掌握
    expect(overview.globalMastered).toBe(2);
    expect(overview.coverage).toEqual([
      { deckId: "cet4_core", name: "CET-4 核心高频", mastered: 2, total: 3, percent: (2 / 3) * 100 },
      { deckId: "cet6_full", name: "CET-6 完整词库", mastered: 1, total: 2, percent: 50 },
      { deckId: "challenge_100", name: "100词闪电挑战包", mastered: 1, total: 2, percent: 50 },
    ]);
  });

  it("100 词包内部 ID 进度映射回词目，与 CET 词目共享去重", () => {
    const progress = [
      progressEntry("c100_0001", { pool: 1, validHits: 2 }),
      progressEntry("apple", { pool: 1, validHits: 2 }),
      progressEntry("c100_0002", { pool: 1, validHits: 2 }),
    ];
    const overview = computeVocabularyOverview(progress, decks);
    // apple(挑战包/CET 去重) + cat = 2
    expect(overview.globalMastered).toBe(2);
    expect(overview.coverage[0].mastered).toBe(1);
    expect(overview.coverage[2].mastered).toBe(2);
  });

  it("左滑手动标记不计入验收资产/段位，单独计入 globalManual", () => {
    const progress = [
      progressEntry("apple", { pool: 1, validHits: 2, isMasteredManual: false }),
      progressEntry("book", { pool: 1, validHits: 2, isMasteredManual: true }),
      progressEntry("dog", { pool: 1, validHits: 2, isMasteredManual: true }),
    ];
    const overview = computeVocabularyOverview(progress, decks);
    // 验收资产仅 apple；book/dog 为扫读标记（dog 在 cet6_full 中）
    expect(overview.globalMastered).toBe(1);
    expect(overview.globalManual).toBe(2);
    // 各词库覆盖率仍包含显式标记的掌握词（cet4: apple+book；cet6_full: apple+dog）
    expect(overview.coverage[0].mastered).toBe(2);
    expect(overview.coverage[1].mastered).toBe(2);
  });

  it("未加载词库时只计入词目形式的已掌握进度，不把内部 ID 当词目", () => {
    const progress = [
      progressEntry("apple", { pool: 1, validHits: 2 }),
      progressEntry("c100_0001", { pool: 1, validHits: 2 }),
    ];
    const overview = computeVocabularyOverview(progress, []);
    expect(overview.globalMastered).toBe(1);
  });
});

describe("composeLeaderboard", () => {
  it("合并当前用户实时词汇量并按总词数降序排名", () => {
    const snapshot = {
      source: "mock",
      updatedAt: 1,
      currentUserId: "me",
      entries: [
        { id: "a", nickname: "甲", totalWords: 500 },
        { id: "me", nickname: "我", totalWords: 0 },
        { id: "b", nickname: "乙", totalWords: 100 },
      ],
    };
    const rows = composeLeaderboard(snapshot, {
      id: "me",
      nickname: "我",
      totalWords: 65,
    });
    expect(rows.map((row) => [row.rank, row.id, row.totalWords])).toEqual([
      [1, "a", 500],
      [2, "b", 100],
      [3, "me", 65],
    ]);
    expect(rows[0].tierName).toBe("荣耀黄金");
    expect(rows[2].isCurrentUser).toBe(true);
    expect(rows[2].tierName).toBe("倔强青铜");
    expect(rows[2].tierLabel).toBe("倔强青铜 · 6星");
  });
});
