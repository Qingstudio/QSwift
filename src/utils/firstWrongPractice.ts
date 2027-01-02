import type { VocabStudySession } from "@/core/studySessionTypes";
import type { PracticeScope } from "@/state/activeGroup";

/** 按原组顺序、首次判定为错的词去重 */
export function firstWrongWordIdsFromSession(
  session: VocabStudySession | null,
  anchorGroupWordIds: readonly string[]
): string[] {
  if (!session) {
    return [];
  }
  const wrongSet = new Set(
    session.items
      .filter((i) => i.first_outcome === "incorrect")
      .map((i) => i.word_id)
  );
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of anchorGroupWordIds) {
    if (!wrongSet.has(id) || seen.has(id)) {
      continue;
    }
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function buildFirstWrongPracticeScope(params: {
  session: VocabStudySession;
  anchorGroupWordIds: readonly string[];
}): PracticeScope | null {
  const ids = firstWrongWordIdsFromSession(params.session, params.anchorGroupWordIds);
  if (ids.length === 0) {
    return null;
  }
  return {
    kind: "first-wrong",
    starredOnly: false,
    query: "",
    statusFilter: "",
    orderedCandidateIds: ids,
    firstWrongWordIds: ids,
    parentStudySessionId: params.session.id,
  };
}