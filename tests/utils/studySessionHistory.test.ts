import { describe, expect, it } from "vitest";
import type { VocabStudySession } from "../../src/core/studySessionTypes";
import {
  studyStreakDaysFrom,
  todayLearnedCountFrom,
} from "../../src/core/studySessionLog";
import {
  buildSessionDetailRows,
  formatSessionTimeLabel,
  sessionStatLabel,
  sortSessionsByCompletedDesc,
} from "../../src/utils/studySessionHistory";
import type { WordItem } from "../../src/core/types";

function makeSession(
  partial: Partial<VocabStudySession> & { id: string }
): VocabStudySession {
  return {
    started_at: partial.completed_at ?? 0,
    completed_at: partial.completed_at ?? 0,
    duration_ms: 60_000,
    total_count: partial.items?.length ?? 0,
    correct_count: 0,
    items: [],
    ...partial,
  };
}

describe("formatSessionTimeLabel", () => {
  // 2027-01-02 15:30 本地时间，避免时区差异
  const now = new Date(2027, 0, 2, 15, 30).getTime();

  it("同一天显示「今天 HH:mm」", () => {
    const t = new Date(2027, 0, 2, 9, 5).getTime();
    expect(formatSessionTimeLabel(t, now)).toBe("今天 09:05");
  });

  it("前一天显示「昨天 HH:mm」", () => {
    const t = new Date(2027, 0, 1, 23, 59).getTime();
    expect(formatSessionTimeLabel(t, now)).toBe("昨天 23:59");
  });

  it("同年更早显示「M月D日 HH:mm」", () => {
    // now 取年中日期，保证存在「同年且非今天/昨天」的样本
    const midYearNow = new Date(2027, 2, 15, 15, 30).getTime();
    const t = new Date(2027, 0, 5, 8, 0).getTime();
    expect(formatSessionTimeLabel(t, midYearNow)).toBe("1月5日 08:00");
  });

  it("跨年显示「YYYY年M月D日」", () => {
    const t = new Date(2025, 10, 20, 8, 0).getTime();
    expect(formatSessionTimeLabel(t, now)).toBe("2025年11月20日");
  });
});

describe("sessionStatLabel", () => {
  it("拼接词数 / 首对率 / 用时", () => {
    const s = makeSession({
      id: "a",
      total_count: 20,
      correct_count: 4,
      duration_ms: 156_000,
    });
    expect(sessionStatLabel(s)).toBe("20 词 · 首对 20% · 2 分 36 秒");
  });

  it("total 为 0 时首对率显示占位符", () => {
    const s = makeSession({ id: "a", total_count: 0, correct_count: 0 });
    expect(sessionStatLabel(s)).toBe("0 词 · 首对 — · 1 分");
  });
});

describe("sortSessionsByCompletedDesc", () => {
  it("按完成时间倒序且不改原数组", () => {
    const a = makeSession({ id: "a", completed_at: 100 });
    const b = makeSession({ id: "b", completed_at: 300 });
    const c = makeSession({ id: "c", completed_at: 200 });
    const sorted = sortSessionsByCompletedDesc([a, b, c]);
    expect(sorted.map((s) => s.id)).toEqual(["b", "c", "a"]);
  });
});

describe("buildSessionDetailRows", () => {
  const words: WordItem[] = [
    {
      id: "condition",
      word: "condition",
      meaning: "n. 条件；状况",
    } as unknown as WordItem,
    {
      id: "c100_0002",
      word: "system",
      meaning: "n. 系统",
    } as unknown as WordItem,
  ];
  const wordsById = new Map(words.map((w) => [w.id, w]));

  it("命中词库时展示词文与释义", () => {
    const s = makeSession({
      id: "a",
      items: [
        { word_id: "condition", first_outcome: "incorrect", attempt_count: 3 },
      ],
    });
    expect(buildSessionDetailRows(s, wordsById)).toEqual([
      {
        wordId: "condition",
        wordText: "condition",
        meaning: "n. 条件；状况",
        firstOutcome: "incorrect",
        attemptCount: 3,
      },
    ]);
  });

  it("未命中词库时回退 word_id，释义为 null", () => {
    const s = makeSession({
      id: "a",
      items: [
        { word_id: "legacy_c4_0001", first_outcome: "correct", attempt_count: 1 },
      ],
    });
    expect(buildSessionDetailRows(s, wordsById)).toEqual([
      {
        wordId: "legacy_c4_0001",
        wordText: "legacy_c4_0001",
        meaning: null,
        firstOutcome: "correct",
        attemptCount: 1,
      },
    ]);
  });

  it("items 顺序保持会话内原序", () => {
    const s = makeSession({
      id: "a",
      items: [
        { word_id: "c100_0002", first_outcome: "correct", attempt_count: 1 },
        { word_id: "condition", first_outcome: "correct", attempt_count: 1 },
      ],
    });
    expect(buildSessionDetailRows(s, wordsById).map((r) => r.wordId)).toEqual([
      "c100_0002",
      "condition",
    ]);
  });
});

describe("todayLearnedCountFrom", () => {
  const now = new Date(2027, 0, 2, 21, 0).getTime();
  const today = new Date(2027, 0, 2, 10, 0).getTime();
  const yesterday = new Date(2027, 0, 1, 10, 0).getTime();

  it("同日多轮按 word_id 去重", () => {
    const sessions = [
      makeSession({
        id: "a",
        completed_at: today,
        total_count: 20,
        items: [
          { word_id: "w1", first_outcome: "correct", attempt_count: 1 },
          { word_id: "w2", first_outcome: "incorrect", attempt_count: 2 },
        ],
      }),
      makeSession({
        id: "b",
        completed_at: today + 1,
        total_count: 5,
        items: [
          { word_id: "w2", first_outcome: "correct", attempt_count: 1 },
          { word_id: "w3", first_outcome: "correct", attempt_count: 1 },
        ],
      }),
    ];
    expect(todayLearnedCountFrom(sessions, now)).toBe(3);
  });

  it("缺少 items 的旧记录回退 total_count 求和", () => {
    const sessions = [
      makeSession({ id: "a", completed_at: today, total_count: 20, items: [] }),
    ];
    expect(todayLearnedCountFrom(sessions, now)).toBe(20);
  });

  it("非今日会话不计入", () => {
    const sessions = [
      makeSession({
        id: "a",
        completed_at: yesterday,
        total_count: 20,
        items: [{ word_id: "w1", first_outcome: "correct", attempt_count: 1 }],
      }),
    ];
    expect(todayLearnedCountFrom(sessions, now)).toBe(0);
  });
});

describe("studyStreakDaysFrom", () => {
  const now = new Date(2027, 0, 2, 21, 0).getTime();
  const day = 24 * 60 * 60 * 1000;

  function at(offsetDaysAgo: number): number {
    return now - offsetDaysAgo * day;
  }

  it("今天 + 昨天连续 = 2", () => {
    const sessions = [
      makeSession({ id: "a", completed_at: at(0) }),
      makeSession({ id: "b", completed_at: at(1) }),
    ];
    expect(studyStreakDaysFrom(sessions, now)).toBe(2);
  });

  it("今天没学但昨天学了，从昨天起算", () => {
    const sessions = [
      makeSession({ id: "b", completed_at: at(1) }),
      makeSession({ id: "c", completed_at: at(2) }),
    ];
    expect(studyStreakDaysFrom(sessions, now)).toBe(2);
  });

  it("中断后清零", () => {
    const sessions = [
      makeSession({ id: "a", completed_at: at(0) }),
      makeSession({ id: "c", completed_at: at(2) }),
    ];
    expect(studyStreakDaysFrom(sessions, now)).toBe(1);
  });

  it("空列表 = 0", () => {
    expect(studyStreakDaysFrom([], now)).toBe(0);
  });
});
