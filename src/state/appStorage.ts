import { ref } from "vue";
import {
  bootstrapStorageRoot,
  createUniStorageIO,
  persistStorageRoot,
} from "@/adapters/storage";
import { setDeckStorageIo } from "@/adapters/deck/loadDeck";
import { migratePhoneticSystemSettings } from "@/adapters/storage/migratePhoneticSystem";
import type { StorageRoot } from "@/core/types";

const io = createUniStorageIO();
setDeckStorageIo(io);

export const storageRoot = ref<StorageRoot | null>(null);
let bootstrapped = false;

/**
 * 全量 root JSON 序列化 + 同步 setStorageSync 随词量线性变重（6656 词书长期
 * 使用后 root 可达 1MB+），每题作答两次写盘会掉帧。因此写盘走 400ms 节流：
 * 内存 ref 即时更新（所有页面读内存，无一致性问题），磁盘滞后至多一个节流窗口。
 * 任何"从磁盘读 root"的路径（检查点校验、WebDAV 同步结算、备份导出）之前
 * 必须先调用 flushAppStorage()。
 */
const PERSIST_DEBOUNCE_MS = 400;

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingRoot: StorageRoot | null = null;
/** 配额/写入异常提示节流：同一轮失败只提示一次，避免节流重试刷屏 */
let persistWarningShown = false;

/** 立即把待写 root 落盘（无待写时为空操作）。幂等、可安全多处调用。 */
export function flushAppStorage(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!pendingRoot) {
    return;
  }
  const root = pendingRoot;
  try {
    persistStorageRoot(io, root);
    pendingRoot = null;
    persistWarningShown = false;
  } catch (err) {
    // 存储满/IO 异常：保留待写引用供下次 flush 重试，并明确提示用户备份
    pendingRoot = root;
    if (!persistWarningShown) {
      persistWarningShown = true;
      try {
        uni.showToast({
          title: "本地存储写入失败，空间可能已满，请尽快导出备份",
          icon: "none",
          duration: 3200,
        });
      } catch {
        /* 非 uni 环境（单测）忽略 */
      }
    }
    // 继续向上抛出以便调用方的关键路径（如同步前 flush）感知失败
    throw err;
  }
}

export function initAppStorage(): StorageRoot {
  if (!bootstrapped || storageRoot.value == null) {
    const root = bootstrapStorageRoot(io);
    storageRoot.value = root;
    bootstrapped = true;
    return root;
  }
  return storageRoot.value;
}

export function saveAppStorageRoot(root: StorageRoot): void {
  const { root: migrated } = migratePhoneticSystemSettings(root);
  storageRoot.value = migrated;
  pendingRoot = migrated;
  if (persistTimer) {
    clearTimeout(persistTimer);
  }
  persistTimer = setTimeout(flushAppStorage, PERSIST_DEBOUNCE_MS);
}

export function getStorageIO() {
  return io;
}
