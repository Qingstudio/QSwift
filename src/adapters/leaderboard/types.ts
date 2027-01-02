/** 天梯榜榜单数据源契约：本地 Mock 与后续云端同步共用同一接口 */
export interface LeaderboardEntry {
  id: string;
  nickname: string;
  /** 用户去重后的独立词汇量；当前用户该值由本地实时进度覆盖 */
  totalWords: number;
}

export interface LeaderboardSnapshot {
  /** 数据源标识：mock / cloud */
  source: string;
  updatedAt: number;
  currentUserId: string;
  entries: LeaderboardEntry[];
}

export interface LeaderboardDataSource {
  readonly id: string;
  fetchSnapshot(): Promise<LeaderboardSnapshot>;
}
