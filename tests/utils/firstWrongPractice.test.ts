import { describe, expect, it } from "vitest";
import { buildFirstWrongPracticeScope, firstWrongWordIdsFromSession } from "@/utils/firstWrongPractice";
import type { VocabStudySession } from "@/core/studySessionTypes";

const sess: VocabStudySession = {
  id: "s1",
  started_at: 0,
  completed_at: 1000,
  duration_ms: 1000,
  total_count: 3,
  correct_count: 1,
  items: [
    { word_id: "a", first_outcome: "correct", attempt_count: 1 },
    { word_id: "b", first_outcome: "incorrect", attempt_count: 2 },
    { word_id: "c", first_outcome: "incorrect", attempt_count: 1 },
  ],
};

describe("firstWrongPractice", () => {
  it("preserves anchor group order and dedupes", () => {
    expect(firstWrongWordIdsFromSession(sess, ["c", "b", "a", "b"])).toEqual([
      "c",
      "b",
    ]);
  });

  it("builds fixed practice scope", () => {
    const scope = buildFirstWrongPracticeScope({
      session: sess,
      anchorGroupWordIds: ["a", "b", "c"],
    });
    expect(scope?.kind).toBe("first-wrong");
    expect(scope?.orderedCandidateIds).toEqual(["b", "c"]);
    expect(scope?.parentStudySessionId).toBe("s1");
  });
});