import { importStorageJson } from "@/core/backup";
import type { StorageIO } from "@/core/storage";
import type { StorageRoot } from "@/core/types";
import {
  classifySyncDirection,
  isLikelyCorsFailure,
  parseRemoteStorageRoot,
  type SyncDirection,
} from "./conflict";
import type { HttpClient } from "./types";
import {
  loadLastSyncedRemoteUpdatedAt,
  loadRemoteEtag,
  saveLastSyncedRemoteUpdatedAt,
  saveLastSyncTimeMs,
  saveRemoteEtag,
  verifyProgressSnapshot,
  writeProgressSnapshot,
} from "./storageSidecar";
import {
  ensureRemoteDirectory,
  fetchRemoteProgressJson,
  putRemoteProgress,
} from "./webdav";
import type { ConflictContext, SyncFail, SyncResult, WebDavCreds } from "./types";

const MAX_PUT_RETRIES = 2;

export type AutoSyncOutcome =
  | { type: "skipped"; reason: "no_creds" | "already_synced" }
  | { type: "pushed"; lastSynced: number }
  | { type: "conflict"; context: ConflictContext }
  | SyncFail;

export type SyncLocals = {
  /** 发起时的快照；冲突 UI 展示用 */
  localSnapshot: StorageRoot;
  /** 推送 / 判定前读取本机最新进度 */
  refreshLocal: () => StorageRoot;
};

function formatHttpError(action: string, statusCode: number, errMsg?: string): SyncFail {
  if (isLikelyCorsFailure(errMsg, statusCode)) {
    return {
      ok: false,
      code: "H5_CORS",
      message: "浏览器无法直连 WebDAV（CORS）。请改用「导出备份」文件迁移进度。",
    };
  }
  if (statusCode === 401) {
    return {
      ok: false,
      code: "HTTP",
      message: `${action}失败：账号或应用密码错误（HTTP 401）`,
    };
  }
  if (statusCode === 403) {
    return {
      ok: false,
      code: "HTTP",
      message: `${action}失败：权限不足或频率受限（HTTP 403）`,
    };
  }
  if (statusCode === 412) {
    return {
      ok: false,
      code: "HTTP",
      message: `${action}失败：远端已被其他设备更新（HTTP 412）`,
    };
  }
  if (statusCode === 0) {
    return {
      ok: false,
      code: "NETWORK",
      message: `${action}失败：网络超时或无法连接服务端`,
    };
  }
  return {
    ok: false,
    code: "HTTP",
    message: `${action}失败（HTTP ${statusCode}${errMsg ? ` · ${errMsg}` : ""}）`,
  };
}

export async function prepareWebDav(
  http: HttpClient,
  creds: WebDavCreds
): Promise<SyncFail | { ok: true }> {
  const mk = await ensureRemoteDirectory(http, creds);
  if (mk.ok) {
    return { ok: true };
  }
  return formatHttpError("创建远端目录", mk.statusCode, mk.errMsg);
}

/** 轻量测试 WebDAV 连通性与目录权限 */
export async function testWebDavConnection(
  http: HttpClient,
  creds: WebDavCreds
): Promise<SyncFail | { ok: true; hasRemoteFile: boolean }> {
  const prep = await prepareWebDav(http, creds);
  if (!prep.ok) {
    return prep;
  }
  const fetched = await fetchRemoteProgressJson(http, creds);
  if (!fetched.ok) {
    return formatHttpError("读取远端目录", fetched.statusCode, fetched.errMsg);
  }
  return {
    ok: true,
    hasRemoteFile: fetched.statusCode !== 404 && Boolean(fetched.body.trim()),
  };
}

async function readRemoteProgress(
  http: HttpClient,
  creds: WebDavCreds,
  io: StorageIO
): Promise<
  | { ok: true; remote: StorageRoot | null; body: string; etag: string | null; hasRemoteFile: boolean }
  | SyncFail
> {
  const fetched = await fetchRemoteProgressJson(http, creds);
  if (!fetched.ok) {
    return formatHttpError("拉取远端", fetched.statusCode, fetched.errMsg);
  }
  saveRemoteEtag(io, fetched.etag);
  const hasRemoteFile = fetched.statusCode !== 404 && Boolean(fetched.body.trim());
  if (!hasRemoteFile) {
    return { ok: true, remote: null, body: "", etag: fetched.etag, hasRemoteFile: false };
  }
  const remote = parseRemoteStorageRoot(fetched.body);
  if (!remote) {
    return {
      ok: false,
      code: "INVALID_REMOTE",
      message: "远端 progress.json 格式无效",
    };
  }
  return { ok: true, remote, body: fetched.body, etag: fetched.etag, hasRemoteFile: true };
}

function conflictContext(
  local: StorageRoot,
  remote: StorageRoot,
  body: string,
  direction: SyncDirection
): ConflictContext {
  return {
    localProgressUpdatedAt: local.progressUpdatedAt,
    remoteProgressUpdatedAt: remote.progressUpdatedAt,
    remoteRootJson: body,
    direction,
  };
}

function mergeSettingsForPush(fresh: StorageRoot, snapshot: StorageRoot): StorageRoot {
  if (fresh.settingsUpdatedAt >= snapshot.settingsUpdatedAt) {
    return fresh;
  }
  return {
    ...fresh,
    settings: snapshot.settings,
    settingsUpdatedAt: snapshot.settingsUpdatedAt,
  };
}

async function putWithRetries(
  http: HttpClient,
  creds: WebDavCreds,
  io: StorageIO,
  resolveRoot: () => StorageRoot
): Promise<SyncFail | { ok: true; pushedProgressUpdatedAt: number }> {
  let lastStatus = 0;
  let lastErr: string | undefined;
  const ifMatch = loadRemoteEtag(io);
  for (let attempt = 0; attempt <= MAX_PUT_RETRIES; attempt += 1) {
    const root = resolveRoot();
    const put = await putRemoteProgress(http, creds, root, { ifMatch: ifMatch ?? undefined });
    if (put.ok) {
      return { ok: true, pushedProgressUpdatedAt: root.progressUpdatedAt };
    }
    lastStatus = put.statusCode;
    lastErr = put.errMsg;
    if (put.statusCode === 412) {
      return formatHttpError("推送", 412, put.errMsg);
    }
    if (isLikelyCorsFailure(put.errMsg, put.statusCode)) {
      return {
        ok: false,
        code: "H5_CORS",
        message: "浏览器无法直连 WebDAV（CORS）。请改用「导出备份」文件迁移进度。",
      };
    }
  }
  return {
    ok: false,
    code: "NETWORK",
    message: `推送失败（HTTP ${lastStatus}${lastErr ? ` · ${lastErr}` : ""}）`,
  };
}

function commitSuccessfulPush(
  io: StorageIO,
  pushedProgressUpdatedAt: number,
  freshAfterPut: StorageRoot
): number {
  saveLastSyncTimeMs(io, Date.now());
  if (freshAfterPut.progressUpdatedAt <= pushedProgressUpdatedAt) {
    saveLastSyncedRemoteUpdatedAt(io, pushedProgressUpdatedAt);
    return pushedProgressUpdatedAt;
  }
  return loadLastSyncedRemoteUpdatedAt(io);
}

/**
 * 结算后自动同步：先 GET，按方向判定；禁止用旧本地覆盖仅更新的远端。
 */
export async function runAutoSyncAfterSettlement(
  http: HttpClient,
  io: StorageIO,
  creds: WebDavCreds,
  locals: StorageRoot | SyncLocals
): Promise<AutoSyncOutcome> {
  const bundle: SyncLocals =
    "refreshLocal" in locals
      ? locals
      : { localSnapshot: locals, refreshLocal: () => locals };
  const prep = await prepareWebDav(http, creds);
  if (!prep.ok) {
    return prep;
  }
  const lastSynced = loadLastSyncedRemoteUpdatedAt(io);
  const remoteRead = await readRemoteProgress(http, creds, io);
  if (!remoteRead.ok) {
    return remoteRead;
  }
  const fresh = bundle.refreshLocal();
  const direction = classifySyncDirection({
    lastSyncedRemoteUpdatedAt: lastSynced,
    localProgressUpdatedAt: fresh.progressUpdatedAt,
    remoteProgressUpdatedAt: remoteRead.remote?.progressUpdatedAt ?? null,
    hasRemoteFile: remoteRead.hasRemoteFile,
  });
  if (direction === "noop") {
    return { type: "skipped", reason: "already_synced" };
  }
  if (direction === "pull_only" || direction === "conflict") {
    if (!remoteRead.remote) {
      return { type: "skipped", reason: "already_synced" };
    }
    return {
      type: "conflict",
      context: conflictContext(
        bundle.localSnapshot,
        remoteRead.remote,
        remoteRead.body,
        direction
      ),
    };
  }
  const resolvePushRoot = () => mergeSettingsForPush(bundle.refreshLocal(), bundle.localSnapshot);
  const put = await putWithRetries(http, creds, io, resolvePushRoot);
  if (!put.ok) {
    if (put.code === "HTTP" && put.message.includes("412")) {
      const reread = await readRemoteProgress(http, creds, io);
      if (reread.ok && reread.remote) {
        return {
          type: "conflict",
          context: conflictContext(
            bundle.localSnapshot,
            reread.remote,
            reread.body,
            "conflict"
          ),
        };
      }
    }
    return put;
  }
  const synced = commitSuccessfulPush(io, put.pushedProgressUpdatedAt, bundle.refreshLocal());
  return { type: "pushed", lastSynced: synced };
}

export type ManualPullOutcome =
  | { type: "applied"; root: StorageRoot }
  | { type: "noop"; message: string }
  | { type: "conflict"; context: ConflictContext }
  | SyncFail;

export async function runManualPull(
  http: HttpClient,
  io: StorageIO,
  creds: WebDavCreds,
  locals: StorageRoot | SyncLocals
): Promise<ManualPullOutcome> {
  const bundle: SyncLocals =
    "refreshLocal" in locals
      ? locals
      : { localSnapshot: locals, refreshLocal: () => locals };
  const prep = await prepareWebDav(http, creds);
  if (!prep.ok) {
    return prep;
  }
  const lastSynced = loadLastSyncedRemoteUpdatedAt(io);
  const remoteRead = await readRemoteProgress(http, creds, io);
  if (!remoteRead.ok) {
    return remoteRead;
  }
  const fresh = bundle.refreshLocal();
  if (!remoteRead.hasRemoteFile || !remoteRead.remote) {
    return { type: "noop", message: "远端尚无进度文件" };
  }
  const direction = classifySyncDirection({
    lastSyncedRemoteUpdatedAt: lastSynced,
    localProgressUpdatedAt: fresh.progressUpdatedAt,
    remoteProgressUpdatedAt: remoteRead.remote.progressUpdatedAt,
    hasRemoteFile: true,
  });
  if (direction === "push_only" || direction === "conflict") {
    return {
      type: "conflict",
      context: conflictContext(
        bundle.localSnapshot,
        remoteRead.remote,
        remoteRead.body,
        direction
      ),
    };
  }
  if (remoteRead.remote.progressUpdatedAt <= fresh.progressUpdatedAt) {
    saveLastSyncTimeMs(io, Date.now());
    return { type: "noop", message: "本地已是最新进度" };
  }
  // 手动拉取与冲突"用云端"走同一套强校验：弱解析通过不等于语义合法，
  // 拒绝 pool 越界/重复 ID/非法枚举等损坏 JSON 直接落盘污染本地
  const parsed = importStorageJson(remoteRead.body, {
    localDeviceId: fresh.deviceId,
    localRoot: fresh,
  });
  if (!parsed.ok) {
    return {
      ok: false,
      code: "INVALID_REMOTE",
      message: `云端进度校验失败，已中止拉取：${parsed.error}`,
    };
  }
  writeProgressSnapshot(io, fresh);
  if (!verifyProgressSnapshot(io, fresh)) {
    return {
      ok: false,
      code: "INVALID_REMOTE",
      message: "无法写入本地恢复快照，已中止拉取",
    };
  }
  saveLastSyncedRemoteUpdatedAt(io, remoteRead.remote.progressUpdatedAt);
  saveLastSyncTimeMs(io, Date.now());
  return { type: "applied", root: parsed.root };
}

export type ManualPushOutcome =
  | { type: "pushed"; lastSynced: number }
  | { type: "noop"; message: string }
  | { type: "conflict"; context: ConflictContext }
  | SyncFail;

export async function runManualPush(
  http: HttpClient,
  io: StorageIO,
  creds: WebDavCreds,
  locals: StorageRoot | SyncLocals
): Promise<ManualPushOutcome> {
  const bundle: SyncLocals =
    "refreshLocal" in locals
      ? locals
      : { localSnapshot: locals, refreshLocal: () => locals };
  const prep = await prepareWebDav(http, creds);
  if (!prep.ok) {
    return prep;
  }
  const lastSynced = loadLastSyncedRemoteUpdatedAt(io);
  const remoteRead = await readRemoteProgress(http, creds, io);
  if (!remoteRead.ok) {
    return remoteRead;
  }
  const fresh = bundle.refreshLocal();
  const direction = classifySyncDirection({
    lastSyncedRemoteUpdatedAt: lastSynced,
    localProgressUpdatedAt: fresh.progressUpdatedAt,
    remoteProgressUpdatedAt: remoteRead.remote?.progressUpdatedAt ?? null,
    hasRemoteFile: remoteRead.hasRemoteFile,
  });
  if (direction === "noop") {
    saveLastSyncTimeMs(io, Date.now());
    return { type: "noop", message: "本地与云端已对齐，无需推送" };
  }
  if (direction === "pull_only" || direction === "conflict") {
    if (!remoteRead.remote) {
      return formatHttpError("推送", 0, "远端不可用");
    }
    return {
      type: "conflict",
      context: conflictContext(
        bundle.localSnapshot,
        remoteRead.remote,
        remoteRead.body,
        direction
      ),
    };
  }
  const resolvePushRoot = () => mergeSettingsForPush(bundle.refreshLocal(), bundle.localSnapshot);
  const put = await putWithRetries(http, creds, io, resolvePushRoot);
  if (!put.ok) {
    return put;
  }
  const synced = commitSuccessfulPush(io, put.pushedProgressUpdatedAt, bundle.refreshLocal());
  return { type: "pushed", lastSynced: synced };
}

export function applyRemoteWithSnapshot(
  io: StorageIO,
  local: StorageRoot,
  remoteRootJson: string
): SyncResult {
  const parsed = importStorageJson(remoteRootJson, {
    localDeviceId: local.deviceId,
    localRoot: local,
  });
  if (!parsed.ok) {
    return { ok: false, code: "INVALID_REMOTE", message: parsed.error };
  }
  writeProgressSnapshot(io, local);
  if (!verifyProgressSnapshot(io, local)) {
    return { ok: false, code: "INVALID_REMOTE", message: "无法创建恢复快照" };
  }
  saveLastSyncedRemoteUpdatedAt(io, parsed.root.progressUpdatedAt);
  return { ok: true, lastSyncedRemoteUpdatedAt: parsed.root.progressUpdatedAt };
}

export function pushLocalOverRemote(
  io: StorageIO,
  local: StorageRoot
): { ok: true; root: StorageRoot; lastSynced: number } {
  saveLastSyncedRemoteUpdatedAt(io, local.progressUpdatedAt);
  return { ok: true, root: local, lastSynced: local.progressUpdatedAt };
}