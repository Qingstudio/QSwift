import { describe, expect, it } from "vitest";
import { createDefaultStorageRoot } from "@/core/storage";
import { exportStorageJson } from "@/core/backup";
import { createMockHttpClient } from "@/adapters/sync/httpUni";
import {
  runAutoSyncAfterSettlement,
  runManualPull,
  runManualPush,
} from "@/adapters/sync/service";
import { loadLastSyncedRemoteUpdatedAt } from "@/adapters/sync/storageSidecar";
import type { StorageIO } from "@/core/storage";
import type { StorageRoot } from "@/core/types";

function memoryIo(lastSynced: number): StorageIO {
  const m = new Map<string, string>([
    ["vocab.sync.lastSyncedRemoteUpdatedAt", String(lastSynced)],
  ]);
  return {
    get: (k) => m.get(k) ?? null,
    set: (k, v) => {
      m.set(k, v);
    },
  };
}

function creds() {
  return {
    baseUrl: "https://example.com/dav/",
    email: "u@test.com",
    appPassword: "pw",
  };
}

describe("auto sync direction safety", () => {
  it("对齐 100、本地 100、远端 200 时自动同步零 PUT", async () => {
    const local = createDefaultStorageRoot("d", 100);
    const remote = createDefaultStorageRoot("d", 200);
    let putCalled = false;
    const http = createMockHttpClient(async (req) => {
      if (req.method === "MKCOL") {
        return { statusCode: 201, data: "" };
      }
      if (req.method === "GET") {
        return { statusCode: 200, data: exportStorageJson(remote), headers: { etag: '"rv1"' } };
      }
      if (req.method === "PUT") {
        putCalled = true;
        return { statusCode: 201, data: "" };
      }
      return { statusCode: 500, data: "" };
    });
    const io = memoryIo(100);
    const outcome = await runAutoSyncAfterSettlement(http, io, creds(), local);
    expect("type" in outcome && outcome.type).toBe("conflict");
    expect(putCalled).toBe(false);
  });

  it("远端与本地均有 progress 变更时不会自动 PUT", async () => {
    const local = createDefaultStorageRoot("d", 250);
    const remote = createDefaultStorageRoot("d", 300);
    let putCalled = false;
    const http = createMockHttpClient(async (req) => {
      if (req.method === "MKCOL") {
        return { statusCode: 201, data: "" };
      }
      if (req.method === "GET") {
        return { statusCode: 200, data: exportStorageJson(remote) };
      }
      if (req.method === "PUT") {
        putCalled = true;
        return { statusCode: 201, data: "" };
      }
      return { statusCode: 500, data: "" };
    });
    const io = memoryIo(100);
    const outcome = await runAutoSyncAfterSettlement(http, io, creds(), local);
    expect("type" in outcome && outcome.type).toBe("conflict");
    expect(putCalled).toBe(false);
  });

  it("PUT 前读取本机最新进度，发起快照仍较新时不降低水位", async () => {
    const snapshot = createDefaultStorageRoot("d", 100);
    const newer = createDefaultStorageRoot("d", 180);
    const putBodies: string[] = [];
    const io = memoryIo(0);
    let live: StorageRoot = newer;
    const http = createMockHttpClient(async (req) => {
      if (req.method === "MKCOL") {
        return { statusCode: 201, data: "" };
      }
      if (req.method === "GET") {
        return { statusCode: 404, data: "" };
      }
      if (req.method === "PUT") {
        putBodies.push(req.data ?? "");
        return { statusCode: 201, data: "" };
      }
      return { statusCode: 500, data: "" };
    });
    const outcome = await runAutoSyncAfterSettlement(http, io, creds(), {
      localSnapshot: snapshot,
      refreshLocal: () => live,
    });
    expect("type" in outcome && outcome.type).toBe("pushed");
    const putRoot = JSON.parse(putBodies[0]!);
    expect(putRoot.progressUpdatedAt).toBe(180);
    expect(loadLastSyncedRemoteUpdatedAt(io)).toBe(180);
  });

  it("条件写 412 时停止重试", async () => {
    const local = createDefaultStorageRoot("d", 200);
    const remote = createDefaultStorageRoot("d", 100);
    let puts = 0;
    const http = createMockHttpClient(async (req) => {
      if (req.method === "MKCOL") {
        return { statusCode: 201, data: "" };
      }
      if (req.method === "GET") {
        return { statusCode: 200, data: exportStorageJson(remote), headers: { etag: '"stale"' } };
      }
      if (req.method === "PUT") {
        puts += 1;
        return { statusCode: 412, data: "" };
      }
      return { statusCode: 500, data: "" };
    });
    const io = memoryIo(100);
    io.set("vocab.sync.remoteEtag", '"stale"');
    const outcome = await runAutoSyncAfterSettlement(http, io, creds(), local);
    expect("type" in outcome && outcome.type).toBe("conflict");
    expect(puts).toBe(1);
  });

  it("手动拉取在本地较新时阻断", async () => {
    const local = createDefaultStorageRoot("d", 220);
    const remote = createDefaultStorageRoot("d", 180);
    const http = createMockHttpClient(async (req) => {
      if (req.method === "MKCOL") {
        return { statusCode: 201, data: "" };
      }
      if (req.method === "GET") {
        return { statusCode: 200, data: exportStorageJson(remote) };
      }
      return { statusCode: 500, data: "" };
    });
    const io = memoryIo(100);
    const outcome = await runManualPull(http, io, creds(), local);
    expect("type" in outcome && outcome.type).toBe("conflict");
  });

  it("手动推送在远端较新时要求冲突选择", async () => {
    const local = createDefaultStorageRoot("d", 100);
    const remote = createDefaultStorageRoot("d", 200);
    let putCalled = false;
    const http = createMockHttpClient(async (req) => {
      if (req.method === "MKCOL") {
        return { statusCode: 201, data: "" };
      }
      if (req.method === "GET") {
        return { statusCode: 200, data: exportStorageJson(remote) };
      }
      if (req.method === "PUT") {
        putCalled = true;
        return { statusCode: 201, data: "" };
      }
      return { statusCode: 500, data: "" };
    });
    const io = memoryIo(100);
    const outcome = await runManualPush(http, io, creds(), local);
    expect("type" in outcome && outcome.type).toBe("conflict");
    expect(putCalled).toBe(false);
  });
});