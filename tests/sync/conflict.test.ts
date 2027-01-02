import { describe, expect, it } from "vitest";
import { createDefaultStorageRoot } from "@/core/storage";
import { updateSettings } from "@/core/settings";
import { classifySyncDirection, isMkcolSuccess, shouldBlockSilentPush } from "@/adapters/sync/conflict";
import { createMockHttpClient } from "@/adapters/sync/httpUni";
import { ensureRemoteDirectory } from "@/adapters/sync/webdav";
import { runAutoSyncAfterSettlement } from "@/adapters/sync/service";
import type { StorageIO } from "@/core/storage";

function memoryIo(): StorageIO {
  const m = new Map<string, string>();
  return {
    get: (k) => m.get(k) ?? null,
    set: (k, v) => {
      m.set(k, v);
    },
  };
}

describe("sync conflict", () => {
  it("405 视为 MKCOL 成功", () => {
    expect(isMkcolSuccess(201)).toBe(true);
    expect(isMkcolSuccess(405)).toBe(true);
    expect(isMkcolSuccess(404)).toBe(false);
  });

  it("双端 progress 更新后阻断静默 PUT", () => {
    expect(
      shouldBlockSilentPush({
        lastSyncedRemoteUpdatedAt: 100,
        localProgressUpdatedAt: 200,
        remoteProgressUpdatedAt: 300,
      })
    ).toBe(true);
    expect(
      classifySyncDirection({
        lastSyncedRemoteUpdatedAt: 100,
        localProgressUpdatedAt: 100,
        remoteProgressUpdatedAt: 300,
        hasRemoteFile: true,
      })
    ).toBe("pull_only");
    expect(
      shouldBlockSilentPush({
        lastSyncedRemoteUpdatedAt: 100,
        localProgressUpdatedAt: 100,
        remoteProgressUpdatedAt: 300,
      })
    ).toBe(false);
  });

  it("仅 settings 更新不触发盲覆盖阻断", () => {
    const base = createDefaultStorageRoot("d", 100);
    const local = updateSettings(base, { pauseMs: 3000 }, 150);
    expect(local.progressUpdatedAt).toBe(100);
    expect(
      shouldBlockSilentPush({
        lastSyncedRemoteUpdatedAt: 100,
        localProgressUpdatedAt: local.progressUpdatedAt,
        remoteProgressUpdatedAt: 300,
      })
    ).toBe(false);
  });

  it("远端目录 405 仍允许后续自动同步流程", async () => {
    const io = memoryIo();
    io.set("vocab.sync.lastSyncedRemoteUpdatedAt", "0");
    let putCount = 0;
    const http = createMockHttpClient(async (req) => {
      if (req.method === "MKCOL") {
        return { statusCode: 405, data: "" };
      }
      if (req.method === "GET") {
        return { statusCode: 404, data: "" };
      }
      if (req.method === "PUT") {
        putCount += 1;
        return { statusCode: 201, data: "" };
      }
      return { statusCode: 500, data: "" };
    });
    const local = createDefaultStorageRoot("d", 500);
    const creds = {
      baseUrl: "https://example.com/dav/",
      email: "a@b.com",
      appPassword: "secret",
    };
    const mk = await ensureRemoteDirectory(http, creds);
    expect(mk.ok).toBe(true);
    const outcome = await runAutoSyncAfterSettlement(http, io, creds, local);
    expect("type" in outcome && outcome.type === "pushed").toBe(true);
    expect(putCount).toBe(1);
  });
});