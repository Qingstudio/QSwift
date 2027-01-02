import { assertStorageRoot } from "@/core/storage";
import type { StorageRoot } from "@/core/types";

export type SyncDirection = "noop" | "push_only" | "pull_only" | "conflict";

/**
 * 自上次对齐以来的 progress 变更方向（仅 progressUpdatedAt；settings 不参与）。
 */
export function classifySyncDirection(params: {
  lastSyncedRemoteUpdatedAt: number;
  localProgressUpdatedAt: number;
  remoteProgressUpdatedAt: number | null;
  hasRemoteFile: boolean;
}): SyncDirection {
  const { lastSyncedRemoteUpdatedAt, localProgressUpdatedAt, remoteProgressUpdatedAt, hasRemoteFile } =
    params;
  const localChanged = localProgressUpdatedAt > lastSyncedRemoteUpdatedAt;
  const remoteChanged =
    hasRemoteFile &&
    remoteProgressUpdatedAt != null &&
    remoteProgressUpdatedAt > lastSyncedRemoteUpdatedAt;
  if (!localChanged && !remoteChanged) {
    return "noop";
  }
  if (localChanged && remoteChanged) {
    return "conflict";
  }
  if (localChanged) {
    return "push_only";
  }
  return "pull_only";
}

/** @deprecated 使用 classifySyncDirection === 'conflict' */
export function shouldBlockSilentPush(params: {
  lastSyncedRemoteUpdatedAt: number;
  localProgressUpdatedAt: number;
  remoteProgressUpdatedAt: number;
}): boolean {
  return (
    classifySyncDirection({
      ...params,
      remoteProgressUpdatedAt: params.remoteProgressUpdatedAt,
      hasRemoteFile: true,
    }) === "conflict"
  );
}

export function parseRemoteStorageRoot(raw: string): StorageRoot | null {
  try {
    return assertStorageRoot(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** MKCOL 成功：201 创建成功，405 目录已存在 */
export function isMkcolSuccess(statusCode: number): boolean {
  return statusCode === 201 || statusCode === 405;
}

export function isLikelyCorsFailure(errMsg: string | undefined, statusCode: number): boolean {
  if (statusCode > 0) {
    return false;
  }
  const msg = (errMsg ?? "").toLowerCase();
  return (
    msg.includes("cors") ||
    msg.includes("network") ||
    msg.includes("failed to fetch") ||
    msg.includes("request:fail")
  );
}