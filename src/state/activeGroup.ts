import type { ScheduleMode } from "@/core/types";
import type { ReportListSlice } from "@/utils/reportGroupStats";

export type ListSource = "home" | "report";

export interface ActiveGroupState {
  deckId: string;
  mode: ScheduleMode;
  wordIds: string[];
  source?: ListSource;
  reportSlice?: ReportListSlice;
}

let activeGroup: ActiveGroupState | null = null;

export function getActiveGroup(): ActiveGroupState | null {
  return activeGroup;
}

export function setActiveGroup(state: ActiveGroupState): void {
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