import type {
  LeaderboardDataSource,
  LeaderboardEntry,
  LeaderboardSnapshot,
} from "./types";

export const LOCAL_USER_ID = "local-user";
export const LOCAL_USER_NICKNAME = "我";

/** 本地 Mock 榜单（其他用户为静态样例数据） */
const MOCK_PEERS: LeaderboardEntry[] = [
  { id: "u-luchen", nickname: "陆沉", totalWords: 1820 },
  { id: "u-linzhixia", nickname: "林知夏", totalWords: 940 },
  { id: "u-zhouyuan", nickname: "周予安", totalWords: 610 },
  { id: "u-sunian", nickname: "苏念", totalWords: 420 },
  { id: "u-chenyu", nickname: "陈屿", totalWords: 280 },
  { id: "u-guqinghe", nickname: "顾清和", totalWords: 160 },
  { id: "u-jiangxiaoman", nickname: "江小满", totalWords: 48 },
  { id: "u-ache", nickname: "阿澈", totalWords: 22 },
];

export const mockLeaderboardSource: LeaderboardDataSource = {
  id: "mock",
  async fetchSnapshot(): Promise<LeaderboardSnapshot> {
    return {
      source: "mock",
      updatedAt: Date.now(),
      currentUserId: LOCAL_USER_ID,
      entries: [
        ...MOCK_PEERS,
        { id: LOCAL_USER_ID, nickname: LOCAL_USER_NICKNAME, totalWords: 0 },
      ],
    };
  },
};
