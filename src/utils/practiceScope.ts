import type { PracticeScope } from "@/state/activeGroup";

export function mergeConsumedIds(
  scope: PracticeScope | undefined,
  groupWordIds: string[]
): string[] {
  if (!scope) {
    return [...groupWordIds];
  }
  const seen = new Set(scope.consumedIds ?? []);
  for (const id of groupWordIds) {
    seen.add(id);
  }
  return [...seen];
}

export function remainingPracticeIds(
  scope: PracticeScope,
  extraConsumed: string[] = []
): string[] {
  const done = new Set([...(scope.consumedIds ?? []), ...extraConsumed]);
  return scope.orderedCandidateIds.filter((id) => !done.has(id));
}

export function nextPracticeBatch(
  scope: PracticeScope,
  groupSize: number,
  extraConsumed: string[] = []
): string[] {
  return remainingPracticeIds(scope, extraConsumed).slice(0, groupSize);
}

export function remainingPracticeCount(
  scope: PracticeScope,
  extraConsumed: string[] = []
): number {
  return remainingPracticeIds(scope, extraConsumed).length;
}

export function practiceBatchButtonLabel(params: {
  scope: PracticeScope;
  groupSize: number;
  extraConsumed?: string[];
}): string {
  const left = remainingPracticeCount(params.scope, params.extraConsumed);
  if (left <= 0) {
    if (params.scope.kind === "first-wrong") {
      return "首错专练已完成";
    }
    return params.scope.starredOnly ? "星标专练已完成" : "本筛选专练已完成";
  }
  const n = Math.min(params.groupSize, left);
  if (params.scope.kind === "first-wrong") {
    return `再练首错 ${n} 词 →`;
  }
  if (params.scope.starredOnly) {
    return `继续星标 ${n} 词 →`;
  }
  return `继续专练 ${n} 词 →`;
}