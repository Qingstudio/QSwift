import { describe, expect, it } from "vitest";
import { createDefaultStorageRoot } from "../../src/core/storage";
import { updateSettings } from "../../src/core/settings";

describe("storage & settings", () => {
  it("稀疏存储：初始化 progress 长度为 0", () => {
    const root = createDefaultStorageRoot("uuid-1", 100);
    expect(root.progress).toHaveLength(0);
  });

  it("改 pauseMs 不改变 progressUpdatedAt", () => {
    const root = createDefaultStorageRoot("uuid-1", 100);
    const next = updateSettings(root, { pauseMs: 2200 }, 200);
    expect(next.settings.pauseMs).toBe(2200);
    expect(next.settingsUpdatedAt).toBe(200);
    expect(next.progressUpdatedAt).toBe(100);
  });

  it("默认关闭随机口音模式", () => {
    const root = createDefaultStorageRoot("uuid-1", 100);
    expect(root.settings.randomAccent).toBe(false);
  });
});