import { describe, expect, it } from "vitest";
import { classifySyncDirection } from "@/adapters/sync/conflict";

describe("classifySyncDirection", () => {
  it("四种方向", () => {
    expect(
      classifySyncDirection({
        lastSyncedRemoteUpdatedAt: 100,
        localProgressUpdatedAt: 100,
        remoteProgressUpdatedAt: 100,
        hasRemoteFile: true,
      })
    ).toBe("noop");
    expect(
      classifySyncDirection({
        lastSyncedRemoteUpdatedAt: 100,
        localProgressUpdatedAt: 150,
        remoteProgressUpdatedAt: 100,
        hasRemoteFile: true,
      })
    ).toBe("push_only");
    expect(
      classifySyncDirection({
        lastSyncedRemoteUpdatedAt: 100,
        localProgressUpdatedAt: 100,
        remoteProgressUpdatedAt: 200,
        hasRemoteFile: true,
      })
    ).toBe("pull_only");
    expect(
      classifySyncDirection({
        lastSyncedRemoteUpdatedAt: 100,
        localProgressUpdatedAt: 150,
        remoteProgressUpdatedAt: 200,
        hasRemoteFile: true,
      })
    ).toBe("conflict");
  });

  it("首次远端无文件时仅本地变更可推", () => {
    expect(
      classifySyncDirection({
        lastSyncedRemoteUpdatedAt: 0,
        localProgressUpdatedAt: 50,
        remoteProgressUpdatedAt: null,
        hasRemoteFile: false,
      })
    ).toBe("push_only");
  });
});