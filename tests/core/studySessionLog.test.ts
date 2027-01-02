import { describe, expect, it } from "vitest";
import type { StorageIO } from "@/core/storage";
import {
  appendStudySession,
  clearLastStudySessionForTests,
  getLastStudySession,
  loadStudySessions,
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
});