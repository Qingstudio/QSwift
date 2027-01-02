import type { StudyFlowKind } from "@/core/flowKind";
import type { ScheduleMode } from "@/core/types";
import type { ReportListSlice } from "@/utils/reportGroupStats";

export type ListSource = "home" | "report";

export interface PracticeScope {
  kind: "browse-filter" | "first-wrong";
  starredOnly: boolean;
  query: string;
  statusFilter: string;
  orderedCandidateIds: string[];
  /** 本筛选会话内已完成组的词 id（含左滑掌握移出组） */
  consumedIds?: string[];
  /** 首错专练：原组 study session id，子轮不覆盖原战报 */
  parentStudySessionId?: string;
  firstWrongWordIds?: string[];
}

export interface ActiveGroupState {
  deckId: string;
  mode: ScheduleMode;
  wordIds: string[];
  flowKind?: StudyFlowKind;
  source?: ListSource;
  reportSlice?: ReportListSlice;
  practiceScope?: PracticeScope;
}

let activeGroup: ActiveGroupState | null = null;
let rotateExcludeWordIds: string[] = [];

export function getActiveGroup(): ActiveGroupState | null {
  return activeGroup;
}

export function getRotateExcludeWordIds(): string[] {
  return rotateExcludeWordIds;
}

export function setActiveGroup(state: ActiveGroupState): void {
  if (activeGroup?.wordIds.length) {
    rotateExcludeWordIds = [...activeGroup.wordIds];
  }
  activeGroup = state;
}

export function clearActiveGroup(): void {
  activeGroup = null;
}

export function updateActiveGroupWordIds(wordIds: string[]): void {
  if (activeGroup) {
    activeGroup = { ...activeGroup, wordIds };
  }
}