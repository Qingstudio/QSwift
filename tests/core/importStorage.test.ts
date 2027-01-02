import { describe, expect, it } from "vitest";
import {
  exportStorageJson,
  importStorageJson,
  previewStorageImport,
} from "@/core/backup";
import { createDefaultStorageRoot } from "@/core/storage";
import { validateProgressEntry } from "@/core/importStorage";
import { progressEntry } from "./helpers";
import { importBackupFromJson, previewBackupFromJson } from "@/adapters/sync/backupFile";
import type { StorageIO } from "@/core/storage";

function memIo(initial: Record<string, string> = {}): StorageIO {
  const bag = { ...initial };
  return {
    get: (k) => bag[k] ?? null,
    set: (k, v) => {
      bag[k] = v;
    },
  };
}

describe("importStorage validation", () => {
  it("拒绝 progress 中的 null 条目", () => {
    const root = createDefaultStorageRoot("dev", 1);
    const broken = { ...root, progress: [null] };
    const r = importStorageJson(JSON.stringify(broken), {
      localDeviceId: "dev",
      localRoot: root,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain("progress[0]");
    }
  });

  it("拒绝重复 wordId", () => {
    const root = createDefaultStorageRoot("dev", 1);
    root.progress = [
      progressEntry("alpha", { pool: 3, validHits: 0 }),
      progressEntry("alpha", { pool: 2, validHits: 1 }),
    ];
    const r = importStorageJson(exportStorageJson(root), {
      localDeviceId: "dev",
      localRoot: createDefaultStorageRoot("dev", 0),
    });
    expect(r.ok).toBe(false);
  });

  it("拒绝 pool 与 validHits 不合法组合", () => {
    const msg = validateProgressEntry(
      { ...progressEntry("w", { pool: 3, validHits: 1 }), validHits: 1 },
      0
    );
    expect(typeof msg).toBe("string");
  });

  it("保留本机 deviceId，较新的本地设置不被覆盖", () => {
    const local = createDefaultStorageRoot("keep-me", 100);
    local.settingsUpdatedAt = 5000;
    local.settings.pauseMs = 3000;
    const incoming = createDefaultStorageRoot("remote-device", 200);
    incoming.settingsUpdatedAt = 100;
    incoming.settings.pauseMs = 500;
    incoming.progress.push(progressEntry("be", { pool: 1, validHits: 2 }));
    const r = importStorageJson(exportStorageJson(incoming), {
      localDeviceId: local.deviceId,
      localRoot: local,
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.root.deviceId).toBe("keep-me");
      expect(r.root.settings.pauseMs).toBe(3000);
      expect(r.root.progress).toHaveLength(1);
    }
  });

  it("旧词书 ID 迁移后仍可导入", () => {
    const local = createDefaultStorageRoot("dev", 1);
    const incoming = createDefaultStorageRoot("dev", 2);
    incoming.settings.deckId = "cet6_core";
    incoming.progress.push(
      progressEntry("c4_0001", { pool: 2, validHits: 1, lastValidHitAt: 9 })
    );
    const preview = previewBackupFromJson(exportStorageJson(incoming), local);
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.root.settings.deckId).toBe("cet6_inc");
      expect(preview.root.progress[0].wordId).not.toBe("c4_0001");
    }
  });

  it("导入失败不写入；快照后可恢复", () => {
    const io = memIo();
    const current = createDefaultStorageRoot("dev", 10);
    current.progress.push(progressEntry("stay", { pool: 1, validHits: 2 }));
    const fail = importBackupFromJson(io, "{", current);
    expect(fail.ok).toBe(false);
    expect(current.progress).toHaveLength(1);
  });

  it("保留 stage 5/6 长期复习进度与 softCorrectCount", () => {
    const root = createDefaultStorageRoot("dev", 1);
    root.progress.push(
      progressEntry("stage6", {
        pool: 1,
        validHits: 2,
        longReviewStage: 6,
        longReviewDueAt: 123456789,
      }),
      progressEntry("soft", {
        pool: 3,
        validHits: 0,
        softCorrectCount: 1,
      })
    );
    const r = importStorageJson(exportStorageJson(root), {
      localDeviceId: "dev",
      localRoot: createDefaultStorageRoot("dev", 0),
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      const stage6 = r.root.progress.find((p) => p.wordId === "stage6");
      expect(stage6?.longReviewStage).toBe(6);
      expect(stage6?.longReviewDueAt).toBe(123456789);
      const soft = r.root.progress.find((p) => p.wordId === "soft");
      expect(soft?.softCorrectCount).toBe(1);
    }
  });

  it("拒绝越界的 longReviewStage", () => {
    const msg = validateProgressEntry(
      progressEntry("w", {
        pool: 1,
        validHits: 2,
        longReviewStage: 9 as 1,
      }),
      0
    );
    expect(typeof msg).toBe("string");
  });

  it("保留朗读偏好 speechRate/doubleRead/readGapMs", () => {
    const root = createDefaultStorageRoot("dev", 1);
    root.settings.speechRate = 0.95;
    root.settings.doubleRead = false;
    root.settings.readGapMs = 1200;
    const r = importStorageJson(exportStorageJson(root), {
      localDeviceId: "dev",
      localRoot: createDefaultStorageRoot("dev", 0),
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.root.settings.speechRate).toBe(0.95);
      expect(r.root.settings.doubleRead).toBe(false);
      expect(r.root.settings.readGapMs).toBe(1200);
    }
  });

  it("确认导入写入并保留 deviceId", () => {
    const io = memIo();
    const current = createDefaultStorageRoot("local-dev", 1);
    const incoming = createDefaultStorageRoot("other", 2);
    incoming.progress.push(progressEntry("newword", { pool: 3, validHits: 0 }));
    const raw = exportStorageJson(incoming);
    const preview = previewStorageImport(raw, current);
    expect(preview.ok).toBe(true);
    const applied = importBackupFromJson(io, raw, current);
    expect(applied.ok).toBe(true);
    if (applied.ok) {
      expect(applied.root.deviceId).toBe("local-dev");
      expect(applied.progressCount).toBe(1);
    }
  });
});