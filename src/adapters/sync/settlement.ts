import { importStorageJson } from "@/core/backup";
import { persistStorageRoot } from "@/adapters/storage";
import { migrateLemmaProgress } from "@/adapters/storage/migrateLemmaProgress";
import { loadStorageRoot } from "@/core/storage";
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
import { flushAppStorage } from "@/state/appStorage";

const http = createUniHttpClient();

function syncLocals(io: StorageIO, snapshot: StorageRoot) {
  return {
    localSnapshot: snapshot,
    // root 写盘走 400ms 节流，任何从磁盘读 root 的路径先 flush
    refreshLocal: () => {
      flushAppStorage();
      return loadStorageRoot(io) ?? snapshot;
    },
  };
}

export async function syncAfterSettlement(
  local: StorageRoot,
  io: StorageIO
): Promise<StorageRoot | null> {
  const creds = loadWebDavCreds(io);
  if (!creds) {
    return null;
  }
  const outcome = await runAutoSyncAfterSettlement(http, io, creds, syncLocals(io, local));
  if ("ok" in outcome) {
    uni.showToast({ title: outcome.message, icon: "none", duration: 2800 });
    return null;
  }
  if (outcome.type === "skipped" && outcome.reason === "already_synced") {
    return null;
  }
  if (outcome.type === "pushed") {
    uni.showToast({ title: "已同步到云端", icon: "none", duration: 1600 });
    return null;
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
    const parsed = importStorageJson(context.remoteRootJson, {
      localDeviceId: local.deviceId,
      localRoot: local,
    });
    if (!parsed.ok) {
      return null;
    }
    // 落盘对象与返回给页面的 root 必须是同一个（迁移后）引用，
    // 否则随后的节流写会用未迁移的旧 id 形态覆盖磁盘
    const migrated = migrateLemmaProgress(parsed.root).root;
    persistStorageRoot(io, migrated);
    uni.showToast({ title: "已使用云端进度", icon: "none" });
    return migrated;
  }
  flushAppStorage();
  const fresh = loadStorageRoot(io) ?? local;
  const put = await putRemoteProgress(http, creds, fresh, {
    ifMatch: undefined,
  });
  if (!put.ok) {
    uni.showToast({ title: `推送失败（HTTP ${put.statusCode}）`, icon: "none" });
    return null;
  }
  saveLastSyncedRemoteUpdatedAt(io, fresh.progressUpdatedAt);
  saveLastSyncTimeMs(io, Date.now());
  uni.showToast({ title: "已用本地覆盖云端", icon: "none" });
  return null;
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
  const outcome = await runManualPull(http, io, creds, syncLocals(io, local));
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
  // 与冲突"用云端"一致：落盘前执行 lemma 迁移，并返回迁移后的同一对象
  const migrated = migrateLemmaProgress(outcome.root).root;
  persistStorageRoot(io, migrated);
  uni.showToast({ title: "已从云端恢复", icon: "none" });
  return migrated;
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
  const outcome = await runManualPush(http, io, creds, syncLocals(io, local));
  if ("ok" in outcome) {
    uni.showToast({ title: outcome.message, icon: "none", duration: 2800 });
    return null;
  }
  if (outcome.type === "noop") {
    uni.showToast({ title: outcome.message, icon: "none" });
    return null;
  }
  if (outcome.type === "conflict") {
    return handleConflict(outcome.context, local, io, creds, "push");
  }
  uni.showToast({ title: "已推送到云端", icon: "none" });
  return null;
}