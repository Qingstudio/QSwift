import { describe, expect, it } from "vitest";
import type { StorageIO } from "@/core/storage";
import {
  appendStudySession,
  clearLastStudySessionForTests,
  getLastStudySession,
  loadStudySessions,
  todayLearnedCount,
  VOCAB_STUDY_SESSIONS_KEY,
} from "@/core/studySessionLog";
import type { VocabStudySession } from "@/core/studySessionTypes";

function memoryIo(): StorageIO {
  const map = new Map<string, string>();
  return {
    get: (k) => map.get(k) ?? null,
    set: (k, v) => {
      map.set(k, v);
    },
  };
}

const sample: VocabStudySession = {
  id: "s1",
  started_at: 1000,
  completed_at: 2000,
  duration_ms: 1000,
  total_count: 1,
  correct_count: 1,
  items: [{ word_id: "w1", first_outcome: "correct", attempt_count: 1 }],
};

describe("studySessionLog", () => {
  it("追加流水且与进度存储独立", () => {
    clearLastStudySessionForTests();
    const io = memoryIo();
    appendStudySession(io, sample);
    const list = loadStudySessions(io);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe("s1");
    expect(getLastStudySession()?.id).toBe("s1");
    expect(io.get(VOCAB_STUDY_SESSIONS_KEY)).toBeTruthy();
    expect(io.get("vocab.progress.v1")).toBeNull();
  });

  it("今日已学按 word_id 对父轮/子轮重叠词去重", () => {
    const io = memoryIo();
    const now = new Date("2027-01-02T10:00:00").getTime();
    const parent: VocabStudySession = {
      ...sample,
      id: "parent",
      started_at: now - 60000,
      completed_at: now - 30000,
      total_count: 3,
      items: [
        { word_id: "w1", first_outcome: "correct", attempt_count: 1 },
        { word_id: "w2", first_outcome: "incorrect", attempt_count: 2 },
        { word_id: "w3", first_outcome: "correct", attempt_count: 1 },
      ],
    };
    // 首错专练子轮：w2 与父轮重叠，新增 w4
    const child: VocabStudySession = {
      ...sample,
      id: "child",
      started_at: now - 20000,
      completed_at: now,
      total_count: 2,
      items: [
        { word_id: "w2", first_outcome: "correct", attempt_count: 1 },
        { word_id: "w4", first_outcome: "correct", attempt_count: 1 },
      ],
    };
    appendStudySession(io, parent);
    appendStudySession(io, child);
    expect(todayLearnedCount(io, now)).toBe(4);
  });
});