import { assertStorageRoot } from "@/core/storage";
import type { StorageRoot } from "@/core/types";

/**
 * 阻断静默 PUT：远端与本机 progress 自上次对齐后均有变更。
 * 仅比较 progressUpdatedAt，settings 变更不参与（SPEC §6.2 / ARBITRATION §C.10）。
 */
export function shouldBlockSilentPush(params: {
  lastSyncedRemoteUpdatedAt: number;
  localProgressUpdatedAt: number;
  remoteProgressUpdatedAt: number;
}): boolean {
  const { lastSyncedRemoteUpdatedAt, localProgressUpdatedAt, remoteProgressUpdatedAt } =
    params;
  return (
    remoteProgressUpdatedAt > lastSyncedRemoteUpdatedAt &&
    localProgressUpdatedAt > lastSyncedRemoteUpdatedAt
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