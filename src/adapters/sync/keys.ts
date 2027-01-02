/** WebDAV 账号密码（独立键，禁止写入 StorageRoot） */
export const WEBDAV_CREDS_KEY = "vocab.webdav.creds";

/** 最近一次成功对齐时的远端 progressUpdatedAt */
export const LAST_SYNCED_REMOTE_UPDATED_AT_KEY = "vocab.sync.lastSyncedRemoteUpdatedAt";

/** 导入 / 云端覆盖前的本地整包快照 */
export const PROGRESS_SNAPSHOT_KEY = "vocab.progress.snapshot";

/** 最近一次成功完成推/拉同步的本机时间戳（ms，仅用于设置抽屉展示） */
export const LAST_SYNC_TIME_MS_KEY = "vocab.sync.lastSyncTimeMs";

/** 最近一次 GET progress.json 的 ETag（有则条件 PUT） */
export const REMOTE_ETAG_KEY = "vocab.sync.remoteEtag";

export const REMOTE_DIR = "minimalist-vocab";
export const REMOTE_PROGRESS_FILE = "minimalist-vocab/progress.json";

export const DEFAULT_WEBDAV_BASE_URL = "https://dav.jianguoyun.com/dav/";