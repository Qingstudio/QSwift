import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { strToU8, zipSync } from "fflate";

vi.mock("../../src/state/appStorage", () => ({
  initAppStorage: () => ({ settings: { audioBaseUrl: "https://cdn.test/audio" } }),
}));

vi.mock("../../src/adapters/audio/cache", () => ({
  hasCacheStorage: () => true,
  putCachedAudioBlob: vi.fn(async () => true),
  deleteCachedAudio: vi.fn(async () => {}),
}));

import {
  putCachedAudioBlob,
  deleteCachedAudio,
} from "../../src/adapters/audio/cache";
import {
  cancelInstall,
  ensureManifestLoaded,
  installPack,
  offlineManifest,
  offlineState,
  packKeyOf,
  removePack,
  __resetOfflineManagerForTests,
} from "../../src/adapters/audio/offlineManager";
import type { ManifestPack } from "../../src/adapters/audio/audioManifest";
import { __resetOfflineMetaForTests } from "../../src/adapters/audio/offlineMeta";

function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function buildZip(): Uint8Array {
  return zipSync({
    "c4_0001_ab12cd.mp3": strToU8("human-audio-1"),
    "c4_0002_ef3456.mp3": strToU8("human-audio-2"),
  });
}

function makePack(zipBytes: Uint8Array): ManifestPack {
  return {
    packId: "cet4_core",
    accent: "us",
    track: "human",
    wordCount: 2,
    fileCount: 2,
    expectedWordCount: 2,
    complete: true,
    byteSize: zipBytes.length,
    sha256: sha256Hex(zipBytes),
    url: "audio_cet4_core_us_human.zip",
  };
}

describe("offlineManager · 清单解析与离线包安装", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    __resetOfflineManagerForTests();
    __resetOfflineMetaForTests();
    vi.mocked(putCachedAudioBlob).mockClear();
    vi.mocked(deleteCachedAudio).mockClear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("清单未配置基地址 → unconfigured，不发起网络请求", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const m = await ensureManifestLoaded({ baseUrl: "" });
    expect(m).toBeNull();
    expect(offlineState.status).toBe("unconfigured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("清单 404 或缺字段 → missing / invalid，不抛异常", async () => {
    globalThis.fetch = vi.fn(async () => new Response("not found", { status: 404 })) as unknown as typeof fetch;
    expect(await ensureManifestLoaded({ baseUrl: "https://cdn.test/audio" })).toBeNull();
    expect(offlineState.status).toBe("missing");

    globalThis.fetch = vi.fn(async () => new Response("<html>bad</html>", { status: 200 })) as unknown as typeof fetch;
    expect(await ensureManifestLoaded({ baseUrl: "https://cdn.test/audio" })).toBeNull();
    expect(offlineState.status).toBe("invalid");
  });

  it("清单有效 → ready，并同步模块级生效清单", async () => {
    const body = JSON.stringify({
      schemaVersion: 1,
      packs: [makePack(buildZip())],
      humanAttribution: {
        us: {
          c4_0001: {
            file: "c4_0001_ab12cd.mp3",
            hash6: "ab12cd",
            speaker: "Dvortygirl",
            sourceFile: "En-us-be.ogg",
            license: "CC BY-SA 3.0",
          },
        },
      },
    });
    const fetchMock = vi.fn(async () => new Response(body, { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const manifest = await ensureManifestLoaded({ baseUrl: "https://cdn.test/audio" });
    expect(offlineState.status).toBe("ready");
    expect(offlineManifest.value?.packs).toHaveLength(1);
    expect(manifest?.packs[0].track).toBe("human");
    expect(offlineState.baseUrl).toBe("https://cdn.test/audio");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://cdn.test/audio/audio_manifest.json",
      expect.anything()
    );
  });

  it("installPack 下载 → 校验 sha256 → 流式解压 → 按轨道写入缓存 → 记录已安装", async () => {
    const zipBytes = buildZip();
    const pack = makePack(zipBytes);
    globalThis.fetch = vi.fn(async () =>
      new Response(zipBytes, {
        status: 200,
        headers: { "content-length": String(zipBytes.length) },
      })
    ) as unknown as typeof fetch;

    await installPack(pack, { baseUrl: "https://cdn.test/audio" });

    const key = packKeyOf(pack);
    expect(offlineState.installs[key].phase).toBe("done");
    expect(offlineState.installs[key].progress).toBe(100);
    const calls = vi.mocked(putCachedAudioBlob).mock.calls;
    expect(calls.map(([cacheKey]) => cacheKey)).toEqual([
      "us:human:c4_0001",
      "us:human:c4_0002",
    ]);
    expect(calls[0][1]).toBeInstanceOf(Blob);
    const meta = offlineState.installed[key];
    expect(meta).toBeTruthy();
    expect(meta.wordCount).toBe(2);
    expect(meta.cacheKeys).toEqual(["us:human:c4_0001", "us:human:c4_0002"]);
    expect(meta.sha256).toBe(pack.sha256);

    // 删除离线包：逐条清理缓存 + 移除元数据
    await removePack(key);
    expect(vi.mocked(deleteCachedAudio).mock.calls.map(([k]) => k)).toEqual([
      "us:human:c4_0001",
      "us:human:c4_0002",
    ]);
    expect(offlineState.installed[key]).toBeUndefined();
  });

  it("sha256 不一致 → 失败并回滚已写入条目", async () => {
    const zipBytes = buildZip();
    const pack = { ...makePack(zipBytes), sha256: "0".repeat(64) };
    globalThis.fetch = vi.fn(async () =>
      new Response(zipBytes, { status: 200 })
    ) as unknown as typeof fetch;

    await installPack(pack, { baseUrl: "https://cdn.test/audio" });
    const key = packKeyOf(pack);
    expect(offlineState.installs[key].phase).toBe("error");
    expect(offlineState.installs[key].error).toContain("校验失败");
    expect(offlineState.installed[key]).toBeUndefined();
    expect(vi.mocked(putCachedAudioBlob)).not.toHaveBeenCalled();
  });

  it("HTTP 404 → error 状态而非抛异常", async () => {
    const pack = makePack(buildZip());
    globalThis.fetch = vi.fn(async () => new Response("nf", { status: 404 })) as unknown as typeof fetch;
    await installPack(pack, { baseUrl: "https://cdn.test/audio" });
    const state = offlineState.installs[packKeyOf(pack)];
    expect(state.phase).toBe("error");
    expect(state.error).toContain("404");
  });

  it("取消不存在的任务不抛异常", () => {
    expect(() => cancelInstall("cet4_core:us:human")).not.toThrow();
  });
});
