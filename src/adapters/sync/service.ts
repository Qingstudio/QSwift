import { importStorageJson } from "@/core/backup";
import type { StorageIO } from "@/core/storage";
import type { StorageRoot } from "@/core/types";
import {
  isLikelyCorsFailure,
  parseRemoteStorageRoot,
  shouldBlockSilentPush,
} from "./conflict";
import type { HttpClient } from "./types";
import {
  loadLastSyncedRemoteUpdatedAt,
  saveLastSyncedRemoteUpdatedAt,
  saveLastSyncTimeMs,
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
  | { type: "skipped"; reason: "no_creds" }
  | { type: "pushed"; lastSynced: number }
  | { type: "conflict"; context: ConflictContext }
  | SyncFail;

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
  creds: WebDavCreds
): Promise<
  | { ok: true; remote: StorageRoot | null; body: string }
  | SyncFail
> {
  const fetched = await fetchRemoteProgressJson(http, creds);
  if (!fetched.ok) {
    return formatHttpError("拉取远端", fetched.statusCode, fetched.errMsg);
  }
  if (fetched.statusCode === 404 || !fetched.body.trim()) {
    return { ok: true, remote: null, body: "" };
  }
  const remote = parseRemoteStorageRoot(fetched.body);
  if (!remote) {
    return {
      ok: false,
      code: "INVALID_REMOTE",
      message: "远端 progress.json 格式无效",
    };
  }
  return { ok: true, remote, body: fetched.body };
}

function conflictContext(
  local: StorageRoot,
  remote: StorageRoot,
  body: string
): ConflictContext {
  return {
    localProgressUpdatedAt: local.progressUpdatedAt,
    remoteProgressUpdatedAt: remote.progressUpdatedAt,
    remoteRootJson: body,
  };
}

async function putWithRetries(
  http: HttpClient,
  creds: WebDavCreds,
  root: StorageRoot
): Promise<SyncFail | { ok: true }> {
  let lastStatus = 0;
  let lastErr: string | undefined;
  for (let attempt = 0; attempt <= MAX_PUT_RETRIES; attempt += 1) {
    const put = await putRemoteProgress(http, creds, root);
    if (put.ok) {
      return { ok: true };
    }
    lastStatus = put.statusCode;
    lastErr = put.errMsg;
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

/**
 * 结算后自动同步：先 GET，双端 progress 均有未对齐变更则阻断并返回 conflict。
 */
export async function runAutoSyncAfterSettlement(
  http: HttpClient,
  io: StorageIO,
  creds: WebDavCreds,
  local: StorageRoot
): Promise<AutoSyncOutcome> {
  const prep = await prepareWebDav(http, creds);
  if (!prep.ok) {
    return prep;
  }
  const lastSynced = loadLastSyncedRemoteUpdatedAt(io);
  const remoteRead = await readRemoteProgress(http, creds);
  if (!remoteRead.ok) {
    return remoteRead;
  }
  const { remote, body } = remoteRead;
  if (
    remote &&
    shouldBlockSilentPush({
      lastSyncedRemoteUpdatedAt: lastSynced,
      localProgressUpdatedAt: local.progressUpdatedAt,
      remoteProgressUpdatedAt: remote.progressUpdatedAt,
    })
  ) {
    return { type: "conflict", context: conflictContext(local, remote, body) };
  }
  const put = await putWithRetries(http, creds, local);
  if (!put.ok) {
    return put;
  }
  saveLastSyncedRemoteUpdatedAt(io, local.progressUpdatedAt);
  saveLastSyncTimeMs(io, Date.now());
  return { type: "pushed", lastSynced: local.progressUpdatedAt };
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
  local: StorageRoot
): Promise<ManualPullOutcome> {
  const prep = await prepareWebDav(http, creds);
  if (!prep.ok) {
    return prep;
  }
  const lastSynced = loadLastSyncedRemoteUpdatedAt(io);
  const remoteRead = await readRemoteProgress(http, creds);
  if (!remoteRead.ok) {
    return remoteRead;
  }
  const { remote, body } = remoteRead;
  if (!remote) {
    return { type: "noop", message: "远端尚无进度文件" };
  }
  if (
    shouldBlockSilentPush({
      lastSyncedRemoteUpdatedAt: lastSynced,
      localProgressUpdatedAt: local.progressUpdatedAt,
      remoteProgressUpdatedAt: remote.progressUpdatedAt,
    })
  ) {
    return { type: "conflict", context: conflictContext(local, remote, body) };
  }
  if (remote.progressUpdatedAt <= local.progressUpdatedAt) {
    saveLastSyncTimeMs(io, Date.now());
    return { type: "noop", message: "本地已是最新进度" };
  }
  writeProgressSnapshot(io, local);
  saveLastSyncedRemoteUpdatedAt(io, remote.progressUpdatedAt);
  saveLastSyncTimeMs(io, Date.now());
  return { type: "applied", root: remote };
}

export type ManualPushOutcome =
  | { type: "pushed"; lastSynced: number }
  | { type: "conflict"; context: ConflictContext }
  | SyncFail;

export async function runManualPush(
  http: HttpClient,
  io: StorageIO,
  creds: WebDavCreds,
  local: StorageRoot
): Promise<ManualPushOutcome> {
  const prep = await prepareWebDav(http, creds);
  if (!prep.ok) {
    return prep;
  }
  const lastSynced = loadLastSyncedRemoteUpdatedAt(io);
  const remoteRead = await readRemoteProgress(http, creds);
  if (!remoteRead.ok) {
    return remoteRead;
  }
  const { remote, body } = remoteRead;
  if (
    remote &&
    shouldBlockSilentPush({
      lastSyncedRemoteUpdatedAt: lastSynced,
      localProgressUpdatedAt: local.progressUpdatedAt,
      remoteProgressUpdatedAt: remote.progressUpdatedAt,
    })
  ) {
    return { type: "conflict", context: conflictContext(local, remote, body) };
  }
  const put = await putWithRetries(http, creds, local);
  if (!put.ok) {
    return put;
  }
  saveLastSyncedRemoteUpdatedAt(io, local.progressUpdatedAt);
  saveLastSyncTimeMs(io, Date.now());
  return { type: "pushed", lastSynced: local.progressUpdatedAt };
}

export function applyRemoteWithSnapshot(
  io: StorageIO,
  local: StorageRoot,
  remoteRootJson: string
): SyncResult {
  const parsed = importStorageJson(remoteRootJson);
  if (!parsed.ok) {
    return { ok: false, code: "INVALID_REMOTE", message: parsed.error };
  }
  writeProgressSnapshot(io, local);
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