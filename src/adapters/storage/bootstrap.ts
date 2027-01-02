import { STORAGE_KEY } from "@/core/constants";
import {
  createDefaultStorageRoot,
  loadStorageRoot,
  saveStorageRoot,
  type StorageIO,
} from "@/core/storage";
import type { StorageRoot } from "@/core/types";
import { migratePhoneticSystemSettings } from "./migratePhoneticSystem";
import { migrateLemmaProgress } from "./migrateLemmaProgress";

const DEVICE_ID_KEY = "minimalist_vocab_device_id";

/** 损坏原文隔离键前缀：保留坏数据供高级用户/支持排查，不阻塞启动 */
export const CORRUPT_STORAGE_KEY_PREFIX = "vocab.progress.corrupt.";

export interface BootstrapCorruptNotice {
  at: number;
  reason: string;
  backupKey: string;
}

let lastCorruptNotice: BootstrapCorruptNotice | null = null;

/** App 启动后读取并清除一次"本地数据损坏已隔离"通知 */
export function consumeBootstrapCorruptNotice(): BootstrapCorruptNotice | null {
  const notice = lastCorruptNotice;
  lastCorruptNotice = null;
  return notice;
}

function randomDeviceId(): string {
  const cryptoObj =
    typeof globalThis !== "undefined"
      ? (globalThis as { crypto?: Crypto }).crypto
      : undefined;
  if (cryptoObj?.randomUUID) {
    return cryptoObj.randomUUID();
  }
  return `device-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveDeviceId(io: StorageIO): string {
  const existing = io.get(DEVICE_ID_KEY);
  if (existing) {
    return existing;
  }
  const id = randomDeviceId();
  io.set(DEVICE_ID_KEY, id);
  return id;
}

/** 启动时加载 StorageRoot；无数据则写入默认根对象；解析/断言失败时隔离坏数据并自愈 */
export function bootstrapStorageRoot(io: StorageIO): StorageRoot {
  let loaded: StorageRoot | null = null;
  let loadError: unknown = null;
  try {
    loaded = loadStorageRoot(io);
  } catch (err) {
    loadError = err;
  }
  if (loaded) {
    const phonetic = migratePhoneticSystemSettings(loaded);
    const lemma = migrateLemmaProgress(phonetic.root);
    const migrated = lemma.root;
    if (phonetic.changed || lemma.changed) {
      saveStorageRoot(io, migrated);
    }
    return migrated;
  }

  const now = Date.now();
  // 有原文但加载失败 = 数据损坏/被截断/schema 不兼容：先把坏原文转存隔离键，
  // 绝不让白屏卡死，用户仍可从 JSON 备份恢复
  const raw = io.get(STORAGE_KEY);
  if (raw && raw.trim()) {
    const backupKey = `${CORRUPT_STORAGE_KEY_PREFIX}${now}`;
    try {
      io.set(backupKey, raw);
      lastCorruptNotice = {
        at: now,
        reason: loadError instanceof Error ? loadError.message : String(loadError),
        backupKey,
      };
    } catch {
      // 隔离写入也失败（通常是存储满）：仍继续以默认根启动
      lastCorruptNotice = { at: now, reason: "corrupt_and_quota", backupKey: "" };
    }
  }

  const root = createDefaultStorageRoot(resolveDeviceId(io), now);
  saveStorageRoot(io, root);
  return root;
}

export function persistStorageRoot(io: StorageIO, root: StorageRoot): void {
  saveStorageRoot(io, root);
}