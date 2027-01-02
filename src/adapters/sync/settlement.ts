import { importStorageJson } from "@/core/backup";
import { persistStorageRoot } from "@/adapters/storage";
import type { StorageIO } from "@/core/storage";
import type { StorageRoot } from "@/core/types";
import { createUniHttpClient } from "./httpUni";
import { promptSyncConflict } from "./conflictUi";
import type { ConflictChoice } from "./conflictUi";
import {
  loadWebDavCreds,
  saveLastSyncedRemoteUpdatedAt,
  saveLastSyncTimeMs,
} from "./storageSidecar";
import {
  applyRemoteWithSnapshot,
  runAutoSyncAfterSettlement,
  runManualPull,
  runManualPush,
  testWebDavConnection,
} from "./service";
import { putRemoteProgress } from "./webdav";
import type { ConflictContext, WebDavCreds } from "./types";

const http = createUniHttpClient();

export async function syncAfterSettlement(
  local: StorageRoot,
  io: StorageIO
): Promise<StorageRoot | null> {
  const creds = loadWebDavCreds(io);
  if (!creds) {
    return null;
  }
  const outcome = await runAutoSyncAfterSettlement(http, io, creds, local);
  if ("ok" in outcome) {
    uni.showToast({ title: outcome.message, icon: "none", duration: 2800 });
    return null;
  }
  if (outcome.type === "pushed") {
    uni.showToast({ title: "已同步到云端", icon: "none", duration: 1600 });
    return local;
  }
  if (outcome.type === "conflict") {
    return handleConflict(outcome.context, local, io, creds, "auto");
  }
  return null;
}

async function handleConflict(
  context: ConflictContext,
  local: StorageRoot,
  io: StorageIO,
  creds: WebDavCreds,
  mode: "auto" | "pull" | "push"
): Promise<StorageRoot | null> {
  const choice = await promptSyncConflict(context);
  if (choice === "cancel") {
    return null;
  }
  return applyConflictChoice(choice, context, local, io, creds, mode);
}

export async function applyConflictChoice(
  choice: ConflictChoice,
  context: ConflictContext,
  local: StorageRoot,
  io: StorageIO,
  creds: WebDavCreds,
  mode: "auto" | "pull" | "push"
): Promise<StorageRoot | null> {
  if (choice === "cancel") {
    return null;
  }
  if (choice === "use_remote") {
    const applied = applyRemoteWithSnapshot(io, local, context.remoteRootJson);
    if (!applied.ok) {
      uni.showToast({ title: applied.message, icon: "none" });
      return null;
    }
    const parsed = importStorageJson(context.remoteRootJson);
    if (!parsed.ok) {
      return null;
    }
    persistStorageRoot(io, parsed.root);
    uni.showToast({ title: "已使用云端进度", icon: "none" });
    return parsed.root;
  }
  const put = await putRemoteProgress(http, creds, local);
  if (!put.ok) {
    uni.showToast({ title: `推送失败（HTTP ${put.statusCode}）`, icon: "none" });
    return null;
  }
  saveLastSyncedRemoteUpdatedAt(io, local.progressUpdatedAt);
  saveLastSyncTimeMs(io, Date.now());
  uni.showToast({ title: "已用本地覆盖云端", icon: "none" });
  return local;
}

export async function testWebDavSync(io: StorageIO): Promise<boolean> {
  const creds = loadWebDavCreds(io);
  if (!creds) {
    uni.showToast({ title: "请先填写 WebDAV 凭据", icon: "none" });
    return false;
  }
  const res = await testWebDavConnection(http, creds);
  if (!res.ok) {
    uni.showToast({ title: res.message, icon: "none", duration: 3000 });
    return false;
  }
  uni.showToast({
    title: res.hasRemoteFile ? "连接成功（已有云端进度）" : "连接成功（目录就绪）",
    icon: "none",
    duration: 2400,
  });
  return true;
}

export async function manualPullSync(
  local: StorageRoot,
  io: StorageIO
): Promise<StorageRoot | null> {
  const creds = loadWebDavCreds(io);
  if (!creds) {
    uni.showToast({ title: "请先填写 WebDAV 凭据", icon: "none" });
    return null;
  }
  const outcome = await runManualPull(http, io, creds, local);
  if ("ok" in outcome) {
    uni.showToast({ title: outcome.message, icon: "none", duration: 2800 });
    return null;
  }
  if (outcome.type === "noop") {
    uni.showToast({ title: outcome.message, icon: "none" });
    return null;
  }
  if (outcome.type === "conflict") {
    return handleConflict(outcome.context, local, io, creds, "pull");
  }
  persistStorageRoot(io, outcome.root);
  uni.showToast({ title: "已从云端恢复", icon: "none" });
  return outcome.root;
}

export async function manualPushSync(
  local: StorageRoot,
  io: StorageIO
): Promise<StorageRoot | null> {
  const creds = loadWebDavCreds(io);
  if (!creds) {
    uni.showToast({ title: "请先填写 WebDAV 凭据", icon: "none" });
    return null;
  }
  const outcome = await runManualPush(http, io, creds, local);
  if ("ok" in outcome) {
    uni.showToast({ title: outcome.message, icon: "none", duration: 2800 });
    return null;
  }
  if (outcome.type === "conflict") {
    return handleConflict(outcome.context, local, io, creds, "push");
  }
  uni.showToast({ title: "已推送到云端", icon: "none" });
  return local;
}