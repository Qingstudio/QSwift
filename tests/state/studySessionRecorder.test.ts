import { describe, expect, it } from "vitest";
import {
  beginStudySessionRecording,
  finalizeStudySession,
  recordStudyAttempt,
  resetStudySessionRecording,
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
});