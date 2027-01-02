import { describe, expect, it } from "vitest";
import { makeWord, progressEntry } from "../core/helpers";
import { swipeMaster } from "@/core/session";
import { createDefaultStorageRoot } from "@/core/storage";

describe("专练左滑补词在候选内", () => {
  it("星标 12 取 10 开组，补词来自余下候选", () => {
    const words = Array.from({ length: 12 }, (_, i) =>
      makeWord(`s${i}`, `word${i}`)
    );
    const root = createDefaultStorageRoot("d", 1);
    for (const w of words) {
      root.progress.push(
        progressEntry(w.id, { pool: 2, validHits: 1, isStarred: true })
      );
    }
    const group = words.slice(0, 10).map((w) => w.id);
    const replenishIds = words.slice(10).map((w) => w.id);
    const mastered = group[0];
    const result = swipeMaster({
      root,
      words,
      groupWordIds: group,
      wordId: mastered,
      index: 0,
      mode: "all",
      now: 2,
      replenishCandidateIds: replenishIds,
    });
    expect(result.groupWordIds).toHaveLength(10);
    expect(result.replenishedWordId).toBe("s10");
    expect(result.groupWordIds).not.toContain(mastered);
  });
});