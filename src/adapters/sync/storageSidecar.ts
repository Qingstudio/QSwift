import { importStorageJson } from "@/core/backup";
import type { StorageIO } from "@/core/storage";
import type { StorageRoot } from "@/core/types";
import {
  LAST_SYNCED_REMOTE_UPDATED_AT_KEY,
  LAST_SYNC_TIME_MS_KEY,
  PROGRESS_SNAPSHOT_KEY,
  REMOTE_ETAG_KEY,
  WEBDAV_CREDS_KEY,
} from "./keys";
import type { WebDavCreds } from "./types";

export function loadWebDavCreds(io: StorageIO): WebDavCreds | null {
  const raw = io.get(WEBDAV_CREDS_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as WebDavCreds;
    if (
      typeof parsed.baseUrl === "string" &&
      typeof parsed.email === "string" &&
      typeof parsed.appPassword === "string" &&
      parsed.email &&
      parsed.appPassword
    ) {
      return parsed;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function saveWebDavCreds(io: StorageIO, creds: WebDavCreds): void {
  io.set(WEBDAV_CREDS_KEY, JSON.stringify(creds));
}

export function loadLastSyncedRemoteUpdatedAt(io: StorageIO): number {
  const raw = io.get(LAST_SYNCED_REMOTE_UPDATED_AT_KEY);
  if (!raw) {
    return 0;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export function saveLastSyncedRemoteUpdatedAt(io: StorageIO, value: number): void {
  io.set(LAST_SYNCED_REMOTE_UPDATED_AT_KEY, String(value));
}

export function writeProgressSnapshot(io: StorageIO, root: StorageRoot): void {
  io.set(PROGRESS_SNAPSHOT_KEY, JSON.stringify(root));
}

/** 确认快照可读到与写入一致的数据 */
export function verifyProgressSnapshot(io: StorageIO, expected: StorageRoot): boolean {
  const loaded = loadProgressSnapshot(io);
  if (!loaded) {
    return false;
  }
  return (
    loaded.progressUpdatedAt === expected.progressUpdatedAt &&
    loaded.progress.length === expected.progress.length &&
    loaded.deviceId === expected.deviceId
  );
}

export function loadProgressSnapshot(io: StorageIO): StorageRoot | null {
  const raw = io.get(PROGRESS_SNAPSHOT_KEY);
  if (!raw) {
    return null;
  }
  const parsed = importStorageJson(raw);
  return parsed.ok ? parsed.root : null;
}

export function loadLastSyncTimeMs(io: StorageIO): number {
  const raw = io.get(LAST_SYNC_TIME_MS_KEY);
  if (!raw) {
    return 0;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function saveLastSyncTimeMs(io: StorageIO, now: number): void {
  io.set(LAST_SYNC_TIME_MS_KEY, String(now));
}

export function loadRemoteEtag(io: StorageIO): string | null {
  const raw = io.get(REMOTE_ETAG_KEY);
  return raw && raw.trim() ? raw : null;
}

export function saveRemoteEtag(io: StorageIO, etag: string | null): void {
  if (etag && etag.trim()) {
    io.set(REMOTE_ETAG_KEY, etag);
  } else {
    io.set(REMOTE_ETAG_KEY, "");
  }
}