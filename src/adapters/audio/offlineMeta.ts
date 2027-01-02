import type { AudioTrack } from "./audioCacheKeys";
import type { AudioAccent } from "./audioManifest";

/** 已下载离线包的元数据（IndexedDB 持久化，辅以内存兜底） */
export interface InstalledPackMeta {
  /** packId:accent:track */
  key: string;
  packId: string;
  accent: AudioAccent;
  track: AudioTrack;
  wordCount: number;
  byteSize: number;
  sha256: string;
  installedAt: number;
  /** 该包写入 Cache Storage 的 Key 列表（清理时逐条删除） */
  cacheKeys: string[];
}

const DB_NAME = "minimalist-vocab-offline";
const DB_VERSION = 1;
const STORE = "packs";

const memoryStore = new Map<string, InstalledPackMeta>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listInstalledPacks(): Promise<Record<string, InstalledPackMeta>> {
  const db = await openDb();
  const out: Record<string, InstalledPackMeta> = {};
  if (db) {
    try {
      const tx = db.transaction(STORE, "readonly");
      const rows = await requestToPromise(
        tx.objectStore(STORE).getAll() as IDBRequest<InstalledPackMeta[]>
      );
      for (const row of rows) out[row.key] = row;
      return out;
    } catch {
      /* 落到内存表 */
    }
  }
  for (const [k, v] of memoryStore) out[k] = v;
  return out;
}

export async function putInstalledPack(meta: InstalledPackMeta): Promise<void> {
  memoryStore.set(meta.key, meta);
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE, "readwrite");
    await requestToPromise(tx.objectStore(STORE).put(meta));
  } catch {
    /* 内存表已写入 */
  }
}

export async function removeInstalledPack(key: string): Promise<void> {
  memoryStore.delete(key);
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE, "readwrite");
    await requestToPromise(tx.objectStore(STORE).delete(key));
  } catch {
    /* ignore */
  }
}

/** 测试用：清空内存元数据 */
export function __resetOfflineMetaForTests(): void {
  memoryStore.clear();
}
