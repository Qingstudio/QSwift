import { calcRankState } from "@/utils/rankCalculator";
import type { LeaderboardEntry, LeaderboardSnapshot } from "./types";

export interface LeaderboardRow extends LeaderboardEntry {
  rank: number;
  tierName: string;
  tierLabel: string;
  isCurrentUser: boolean;
}

/**
 * 合并榜单快照与当前用户实时词汇量，按去重总词汇量降序排名。
 * 当前用户词数始终以本地实时统计为准，不信任快照中的占位值。
 */
export function composeLeaderboard(
  snapshot: LeaderboardSnapshot,
  currentUser: LeaderboardEntry
): LeaderboardRow[] {
  const peers = snapshot.entries.filter((entry) => entry.id !== currentUser.id);
  const merged = [...peers, currentUser];
  merged.sort((a, b) => {
    if (b.totalWords !== a.totalWords) {
      return b.totalWords - a.totalWords;
    }
    return a.id.localeCompare(b.id);
  });
  return merged.map((entry, index) => {
    const rankState = calcRankState(entry.totalWords);
    return {
      ...entry,
      rank: index + 1,
      tierName: rankState.tier.name,
      tierLabel: rankState.label,
      isCurrentUser: entry.id === currentUser.id,
    };
  });
}
