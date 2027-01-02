import type { ConflictContext } from "./types";

export type ConflictChoice = "use_remote" | "use_local" | "cancel";

export function promptSyncConflict(_context: ConflictContext): Promise<ConflictChoice> {
  return new Promise((resolve) => {
    uni.showActionSheet({
      itemList: ["用云端覆盖本地", "用本地覆盖云端", "取消"],
      success: (res) => {
        if (res.tapIndex === 0) {
          resolve("use_remote");
        } else if (res.tapIndex === 1) {
          resolve("use_local");
        } else {
          resolve("cancel");
        }
      },
      fail: () => resolve("cancel"),
    });
  });
}