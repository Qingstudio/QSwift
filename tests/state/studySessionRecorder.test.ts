import { describe, expect, it } from "vitest";
import {
  beginStudySessionRecording,
  finalizeStudySession,
  pauseStudySessionRecording,
  recordStudyAttempt,
  resetStudySessionRecording,
  resumeStudySessionRecording,
} from "@/state/studySessionRecorder";

describe("studySessionRecorder", () => {
  it("聚合首次作答与尝试次数", () => {
    resetStudySessionRecording();
    beginStudySessionRecording(["a", "b"]);
    recordStudyAttempt("a", false);
    recordStudyAttempt("a", true);
    recordStudyAttempt("b", true);
    const session = finalizeStudySession();
    expect(session).not.toBeNull();
    expect(session!.total_count).toBe(2);
    expect(session!.correct_count).toBe(1);
    expect(session!.items.find((i) => i.word_id === "a")).toMatchObject({
      first_outcome: "incorrect",
      attempt_count: 2,
    });
    expect(session!.items.find((i) => i.word_id === "b")).toMatchObject({
      first_outcome: "correct",
      attempt_count: 1,
    });
    expect(session!.duration_ms).toBeGreaterThanOrEqual(0);
  });

  it("duration_ms 扣除后台暂停时长", () => {
    resetStudySessionRecording();
    const t0 = 10_000;
    beginStudySessionRecording(["a"], t0);
    recordStudyAttempt("a", true);
    // 模拟 1 秒后切后台、5 秒后回前台、再 1 秒结算
    pauseStudySessionRecording(t0 + 1000);
    resumeStudySessionRecording(t0 + 6000);
    const session = finalizeStudySession(t0 + 7000);
    expect(session).not.toBeNull();
    // 墙钟 7s，扣除 5s 暂停 → 活动耗时 2s
    expect(session!.duration_ms).toBe(2000);
  });
});