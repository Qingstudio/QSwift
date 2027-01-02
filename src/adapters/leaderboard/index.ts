import { mockLeaderboardSource } from "./mockSource";
import type { LeaderboardDataSource } from "./types";

export type {
  LeaderboardDataSource,
  LeaderboardEntry,
  LeaderboardSnapshot,
} from "./types";
export { composeLeaderboard, type LeaderboardRow } from "./compose";
export { LOCAL_USER_ID, LOCAL_USER_NICKNAME } from "./mockSource";

// 当前接入本地 Mock 榜单；后续云端同步只需通过 setLeaderboardSource 切换 provider
let activeSource: LeaderboardDataSource = mockLeaderboardSource;

export function getLeaderboardSource(): LeaderboardDataSource {
  return activeSource;
}

export function setLeaderboardSource(source: LeaderboardDataSource): void {
  activeSource = source;
}
