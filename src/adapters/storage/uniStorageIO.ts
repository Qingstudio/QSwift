import type { StorageIO } from "@/core/storage";

/** P02 StorageIO 的 uni.storage 实现（H5 / App 通用） */
export function createUniStorageIO(): StorageIO {
  return {
    get(key: string): string | null {
      try {
        const value = uni.getStorageSync(key);
        if (value === "" || value == null) {
          return null;
        }
        return typeof value === "string" ? value : JSON.stringify(value);
      } catch {
        return null;
      }
    },
    set(key: string, value: string): void {
      uni.setStorageSync(key, value);
    },
  };
}