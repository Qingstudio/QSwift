import { describe, expect, it } from "vitest";
import { createDefaultStorageRoot } from "../../src/core/storage";
import { migratePhoneticSystemSettings } from "../../src/adapters/storage/migratePhoneticSystem";

describe("migratePhoneticSystem", () => {
  it("新用户默认保留 phoneticSystem=us", () => {
    const root = createDefaultStorageRoot("d1", 1);
    const { root: next, changed } = migratePhoneticSystemSettings(root);
    expect(changed).toBe(false);
    expect(next.settings.phoneticSystem).toBe("us");
    expect("pronunciationAccent" in next.settings).toBe(false);
  });

  it("优先采用背单词旧配置，并清除废弃字段", () => {
    const root = createDefaultStorageRoot("d1", 1);
    (root.settings as Record<string, unknown>).pronunciationAccent = "uk";
    (root.settings as Record<string, unknown>).phoneticsPronunciationAccent = "us";
    delete (root.settings as Record<string, unknown>).phoneticSystem;

    const { root: next, changed } = migratePhoneticSystemSettings(root);
    expect(changed).toBe(true);
    expect(next.settings.phoneticSystem).toBe("uk");
    expect("pronunciationAccent" in next.settings).toBe(false);
    expect("phoneticsPronunciationAccent" in next.settings).toBe(false);
  });

  it("无背单词配置时回退音标课堂旧字段", () => {
    const root = createDefaultStorageRoot("d1", 1);
    (root.settings as Record<string, unknown>).phoneticsPronunciationAccent = "uk";
    delete (root.settings as Record<string, unknown>).phoneticSystem;

    const { root: next } = migratePhoneticSystemSettings(root);
    expect(next.settings.phoneticSystem).toBe("uk");
  });

  it("旧版设置缺少 randomAccent 时迁移补全为 false 并标记 changed", () => {
    const root = createDefaultStorageRoot("d1", 1);
    delete (root.settings as Record<string, unknown>).randomAccent;

    const { root: next, changed } = migratePhoneticSystemSettings(root);
    expect(changed).toBe(true);
    expect(next.settings.randomAccent).toBe(false);
    expect(next.settings.phoneticSystem).toBe("us");
  });

  it("已存在 randomAccent=true 时保留用户选择", () => {
    const root = createDefaultStorageRoot("d1", 1);
    root.settings.randomAccent = true;

    const { root: next, changed } = migratePhoneticSystemSettings(root);
    expect(changed).toBe(false);
    expect(next.settings.randomAccent).toBe(true);
  });
});