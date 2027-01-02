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

/** 启动时加载 StorageRoot；无数据则写入默认根对象 */
export function bootstrapStorageRoot(io: StorageIO): StorageRoot {
  const loaded = loadStorageRoot(io);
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
  const root = createDefaultStorageRoot(resolveDeviceId(io), now);
  saveStorageRoot(io, root);
  return root;
}

export function persistStorageRoot(io: StorageIO, root: StorageRoot): void {
  saveStorageRoot(io, root);
}