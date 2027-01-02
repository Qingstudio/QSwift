import { describe, expect, it } from "vitest";
import { buildQuizQueue } from "../../src/core/phonicsQuiz";
import {
  parsePhonicsQuizCheckpoint,
  PHONICS_QUIZ_CHECKPOINT_VERSION,
  serializePhonicsQuizCheckpoint,
} from "../../src/composables/phonicsQuizCheckpoint";

function makeState(overrides: Record<string, unknown> = {}) {
  const queue = buildQuizQueue("group", { groupId: "monophthongs", accent: "us" });
  return {
    mode: "group" as const,
    groupId: "monophthongs",
    queue,
    currentIndex: 2,
    answered: true,
    lastCorrect: false,
    selectedId: queue[2]!.target.id,
    completed: false,
    ...overrides,
  };
}

describe("phonicsQuizCheckpoint", () => {
  it("序列化 → 解析往返保留中断态", () => {
    const state = makeState();
    const cp = serializePhonicsQuizCheckpoint("us", state, 12345);
    expect(cp).not.toBeNull();
    const parsed = parsePhonicsQuizCheckpoint(JSON.stringify(cp), "us");
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe(PHONICS_QUIZ_CHECKPOINT_VERSION);
    expect(parsed?.savedAt).toBe(12345);
    expect(parsed?.mode).toBe("group");
    expect(parsed?.groupId).toBe("monophthongs");
    expect(parsed?.currentIndex).toBe(2);
    expect(parsed?.answered).toBe(true);
    expect(parsed?.selectedId).toBe(state.selectedId);
    expect(parsed?.queue).toHaveLength(state.queue.length);
    expect(parsed?.queue[2]!.target.id).toBe(state.queue[2]!.target.id);
  });

  it("已完成态与空队列不产生检查点", () => {
    expect(serializePhonicsQuizCheckpoint("us", makeState({ completed: true }))).toBeNull();
    expect(
      serializePhonicsQuizCheckpoint("us", makeState({ queue: [] }))
    ).toBeNull();
  });

  it("拒绝损坏 JSON / 错误版本 / 口音不一致", () => {
    expect(parsePhonicsQuizCheckpoint(null, "us")).toBeNull();
    expect(parsePhonicsQuizCheckpoint("{not-json", "us")).toBeNull();
    const cp = serializePhonicsQuizCheckpoint("us", makeState())!;
    expect(
      parsePhonicsQuizCheckpoint(JSON.stringify({ ...cp, version: 99 }), "us")
    ).toBeNull();
    expect(parsePhonicsQuizCheckpoint(JSON.stringify(cp), "uk")).toBeNull();
  });

  it("拒绝越界下标与已作答但缺 selectedId 的不可还原态", () => {
    const cp = serializePhonicsQuizCheckpoint("us", makeState())!;
    expect(
      parsePhonicsQuizCheckpoint(
        JSON.stringify({ ...cp, currentIndex: 999 }),
        "us"
      )
    ).toBeNull();
    expect(
      parsePhonicsQuizCheckpoint(
        JSON.stringify({ ...cp, answered: true, selectedId: null }),
        "us"
      )
    ).toBeNull();
    expect(
      parsePhonicsQuizCheckpoint(
        JSON.stringify({ ...cp, mode: "bogus" }),
        "us"
      )
    ).toBeNull();
  });

  it("未作答态允许 selectedId 为 null", () => {
    const cp = serializePhonicsQuizCheckpoint(
      "us",
      makeState({ answered: false, lastCorrect: false, selectedId: null })
    )!;
    const parsed = parsePhonicsQuizCheckpoint(JSON.stringify(cp), "us");
    expect(parsed?.answered).toBe(false);
    expect(parsed?.selectedId).toBeNull();
  });
});
