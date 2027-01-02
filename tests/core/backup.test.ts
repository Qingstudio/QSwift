import { describe, expect, it } from "vitest";
import { importStorageJson, exportStorageJson } from "../../src/core/backup";
import { createDefaultStorageRoot } from "../../src/core/storage";

describe("backup import", () => {
  it("导入非法 JSON 被拒绝", () => {
    expect(importStorageJson("{not-json").ok).toBe(false);
    expect(importStorageJson(JSON.stringify({ schemaVersion: 2 })).ok).toBe(
      false
    );
  });

  it("合法根对象可往返", () => {
    const root = createDefaultStorageRoot("d1", 1);
    const result = importStorageJson(exportStorageJson(root));
    expect(result.ok).toBe(true);
  });

  it("导入缺字段文件失败", () => {
    const root = createDefaultStorageRoot("d1", 1);
    const broken = { ...root };
    // @ts-expect-error test invalid
    delete broken.settingsUpdatedAt;
    expect(importStorageJson(JSON.stringify(broken)).ok).toBe(false);
  });

  it("导出再导入后 progress 条数不变", () => {
    const root = createDefaultStorageRoot("d1", 1);
    root.progress.push({
      wordId: "c100_0001",
      pool: 2,
      validHits: 1,
      isStarred: false,
      isMasteredManual: false,
      lastValidHitAt: 1,
      reviewCount: 1,
      updatedAt: 1,
      deviceId: "d1",
    });
    const count = root.progress.length;
    const re = importStorageJson(exportStorageJson(root));
    expect(re.ok).toBe(true);
    if (re.ok) {
      expect(re.root.progress.length).toBe(count);
    }
    const exported = exportStorageJson(root);
    expect(exported.includes("webdav")).toBe(false);
    expect(exported.includes("appPassword")).toBe(false);
  });

  it("盲听设置（可选字段）往返保持兼容", () => {
    const root = createDefaultStorageRoot("d1", 1);
    root.settings.blindListen = true;
    const re = importStorageJson(exportStorageJson(root));
    expect(re.ok).toBe(true);
    if (re.ok) {
      expect(re.root.settings.blindListen).toBe(true);
    }
  });
});