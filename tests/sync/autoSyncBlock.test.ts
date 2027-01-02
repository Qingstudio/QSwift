import { describe, expect, it } from "vitest";
import { createDefaultStorageRoot } from "@/core/storage";
import { exportStorageJson } from "@/core/backup";
import { createMockHttpClient } from "@/adapters/sync/httpUni";
import { runAutoSyncAfterSettlement } from "@/adapters/sync/service";
import type { StorageIO } from "@/core/storage";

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

describe("auto sync blind overwrite block", () => {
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
    const creds = {
      baseUrl: "https://example.com/dav/",
      email: "u@test.com",
      appPassword: "pw",
    };
    const outcome = await runAutoSyncAfterSettlement(http, io, creds, local);
    expect("type" in outcome && outcome.type).toBe("conflict");
    expect(putCalled).toBe(false);
  });
});