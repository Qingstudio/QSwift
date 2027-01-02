import { describe, expect, it } from "vitest";
import {
  beginStudySessionRecording,
  peekStudyAttemptMeta,
  recordStudyAttempt,
  undoStudyAttempt,
} from "@/state/studySessionRecorder";

describe("studySessionRecorder undo", () => {
  it("撤销最后一次作答计数与首次结果", () => {
    beginStudySessionRecording(["a"]);
    const before = peekStudyAttemptMeta("a");
    recordStudyAttempt("a", false);
    undoStudyAttempt("a", {
      attemptsBefore: before.attemptsBefore,
      firstOutcomeBefore: before.firstOutcomeBefore,
      touchedFirstOutcome: true,
    });
    const after = peekStudyAttemptMeta("a");
    expect(after.attemptsBefore).toBe(0);
    expect(after.firstOutcomeBefore).toBeUndefined();
  });
});