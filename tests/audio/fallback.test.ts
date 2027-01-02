import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeWord } from "../core/helpers";

vi.mock("../../src/adapters/audio/cache", () => ({
  getCachedAudioUrl: vi.fn(),
  builtinReachable: vi.fn(),
  cacheRemoteAudio: vi.fn(),
  getCachedPlayableUrl: vi.fn(),
  downloadToCache: vi.fn(),
}));

import {
  builtinReachable,
  cacheRemoteAudio,
  getCachedAudioUrl,
} from "../../src/adapters/audio/cache";
import {
  buildFallbackSources,
  prefetchWordAudio,
} from "../../src/adapters/audio/fallback";
import type { AudioManifest } from "../../src/adapters/audio/audioManifest";

const HUMAN_FILE = "c4_0001_ab12cd.mp3";

const manifest: AudioManifest = {
  schemaVersion: 1,
  packs: [],
  humanAttribution: {
    us: {
      c4_0001: {
        file: HUMAN_FILE,
        hash6: "ab12cd",
        word: "government",
        speaker: "Dvortygirl",
        sourceFile: "En-us-government.ogg",
        sourceUrl: "https://commons.wikimedia.org/wiki/File:En-us-government.ogg",
        license: "CC BY-SA 3.0",
      },
    },
    uk: {},
  },
};

describe("buildFallbackSources · unified 四级降级链（含口音隔离）", () => {
  beforeEach(() => {
    vi.mocked(getCachedAudioUrl).mockReset();
    vi.mocked(builtinReachable).mockReset();
    vi.mocked(cacheRemoteAudio).mockReset();
  });

  it("US: 按 cache -> builtin -> cdn 构建（闪电包不走 TTS）", async () => {
    const word = {
      ...makeWord("c100_0001", "government"),
      audioFileUs: "c100_0001_a9f3c2.mp3",
      audioHashUs: "a9f3c2",
      audioUrlUs: "https://cdn/x/us/c100_0001_a9f3c2.mp3",
    };

    vi.mocked(getCachedAudioUrl).mockImplementation(async (key) =>
      key === "us:kokoro:c100_0001" ? "blob:cache" : null
    );
    vi.mocked(builtinReachable).mockResolvedValue(
      "/static/audio/builtin/us/c100_0001_a9f3c2.mp3"
    );

    const sources = await buildFallbackSources(word, { accent: "us" });
    expect(sources.map((s) => s.kind)).toEqual(["cache", "builtin", "cdn"]);
    expect(sources.every((s) => s.track === "kokoro")).toBe(true);
    expect(getCachedAudioUrl).toHaveBeenCalledWith("us:kokoro:c100_0001");
    expect(builtinReachable).toHaveBeenCalledWith(
      "c100_0001_a9f3c2.mp3",
      "us"
    );
    expect(sources[2].target).toBe("https://cdn/x/us/c100_0001_a9f3c2.mp3");
  });

  it("四六级：不走系统 TTS 兜底", async () => {
    const word = {
      ...makeWord("be", "be"),
      id: "be",
      deckId: "cet4_core",
      audioFileUs: "be_0ff49c.mp3",
      audioHashUs: "0ff49c",
    };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(null);
    const sources = await buildFallbackSources(word, { accent: "us" });
    expect(sources.every((s) => s.kind !== "tts")).toBe(true);
    expect(sources.every((s) => s.track === "kokoro")).toBe(true);
  });

  it("UK: 严格使用英音文件与英音 CDN，不串用美音字段", async () => {
    const word = {
      ...makeWord("c100_0001", "government"),
      audioFile: "c100_0001_a9f3c2.mp3",
      audioUrl: "https://cdn/x/us/c100_0001_a9f3c2.mp3",
      audioFileUs: "c100_0001_a9f3c2.mp3",
      audioUrlUs: "https://cdn/x/us/c100_0001_a9f3c2.mp3",
      audioFileUk: "c100_0001_b1b2c3.mp3",
      audioHashUk: "b1b2c3",
      audioUrlUk: "https://cdn/x/uk/c100_0001_b1b2c3.mp3",
    };

    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(
      "/static/audio/builtin/uk/c100_0001_b1b2c3.mp3"
    );

    const sources = await buildFallbackSources(word, { accent: "uk" });
    expect(sources.map((s) => s.kind)).toEqual(["builtin", "cdn"]);
    expect(getCachedAudioUrl).toHaveBeenCalledWith("uk:kokoro:c100_0001");
    expect(getCachedAudioUrl).not.toHaveBeenCalledWith("uk:kokoro:c100_0002");
    expect(builtinReachable).toHaveBeenCalledWith(
      "c100_0001_b1b2c3.mp3",
      "uk"
    );
    expect(sources[0].target).toBe(
      "/static/audio/builtin/uk/c100_0001_b1b2c3.mp3"
    );
    expect(sources[1].target).toBe("https://cdn/x/uk/c100_0001_b1b2c3.mp3");
  });

  it("UK 缺失英音元数据时不回退美音文件，直接落到 en-GB TTS", async () => {
    const usOnly = {
      ...makeWord("w_no_uk", "government"),
      deckId: "legacy_misc",
      audioFile: "w_no_uk_a9f3c2.mp3",
      audioUrl: "https://cdn/x/us/w_no_uk_a9f3c2.mp3",
    };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(null);

    const sources = await buildFallbackSources(usOnly, { accent: "uk" });
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({
      kind: "tts",
      target: "government",
      accent: "uk",
    });
    expect(builtinReachable).not.toHaveBeenCalled();
  });

  it("旧格式 WordItem 仅有 audioFile/audioUrl 时仍可用于美音", async () => {
    const legacy = {
      ...makeWord("c100_0002", "system"),
      audioFile: "c100_0002_22168a.mp3",
      audioUrl: "https://cdn/x/us/c100_0002_22168a.mp3",
    };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(
      "/static/audio/builtin/us/c100_0002_22168a.mp3"
    );

    const sources = await buildFallbackSources(legacy);
    expect(sources.map((s) => s.kind)).toEqual(["builtin", "cdn"]);
    expect(sources[0].filename).toBe("c100_0002_22168a.mp3");
    expect(sources[1].target).toBe("https://cdn/x/us/c100_0002_22168a.mp3");
  });

  it("无任何 mp3 元数据时仅保留 TTS", async () => {
    const word = { ...makeWord("w_plain", "test"), deckId: "legacy_misc" };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(null);
    const sources = await buildFallbackSources(word);
    expect(sources).toHaveLength(1);
    expect(sources[0].kind).toBe("tts");
    expect(sources[0].target).toBe("test");
  });

  it("unified 模式即使有真人录音与缓存也不走真人轨", async () => {
    const word = { ...makeWord("c4_0001", "government"), deckId: "legacy_misc" };
    vi.mocked(getCachedAudioUrl).mockImplementation(async (key) =>
      key === "us:human:c4_0001" ? "blob:human-cache" : null
    );
    vi.mocked(builtinReachable).mockResolvedValue(null);

    const sources = await buildFallbackSources(word, {
      mode: "unified",
      manifest,
      baseUrl: "https://cdn.example.com/audio",
    });
    expect(sources.map((s) => s.track)).toEqual(["kokoro"]);
    expect(sources[0].kind).toBe("tts");
    expect(getCachedAudioUrl).not.toHaveBeenCalledWith("us:human:c4_0001");
  });
});

describe("buildFallbackSources · human_first 双轨级联", () => {
  beforeEach(() => {
    vi.mocked(getCachedAudioUrl).mockReset();
    vi.mocked(builtinReachable).mockReset();
  });

  it("真人未缓存：真人 CDN → Kokoro 轨 → TTS", async () => {
    const word = {
      ...makeWord("c4_0001", "government"),
      deckId: "legacy_misc",
      audioFileUs: "c4_0001_aaaaaa.mp3",
      audioUrl: "https://cdn.example.com/audio/kokoro/c4_0001_aaaaaa.mp3",
    };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(null);

    const sources = await buildFallbackSources(word, {
      mode: "human_first",
      manifest,
      baseUrl: "https://cdn.example.com/audio/",
    });

    expect(sources.map((s) => `${s.track}:${s.kind}`)).toEqual([
      "human:cdn",
      "kokoro:cdn",
      "kokoro:tts",
    ]);
    expect(sources[0].target).toBe(
      "https://cdn.example.com/audio/human/us/c4_0001_ab12cd.mp3"
    );
    expect(sources[0].attribution?.speaker).toBe("Dvortygirl");
    expect(sources[0].cacheKey).toBe("us:human:c4_0001");
    expect(sources[1].cacheKey).toBe("us:kokoro:c4_0001");
    // 两条轨道的缓存 Key 互相隔离
    expect(new Set(sources.map((s) => s.cacheKey)).size).toBe(2);
  });

  it("真人已离线（缓存命中）：缓存真人优先，其后仍保留统一轨兜底", async () => {
    const word = { ...makeWord("c4_0001", "government"), deckId: "legacy_misc" };
    vi.mocked(getCachedAudioUrl).mockImplementation(async (key) =>
      key === "us:human:c4_0001" ? "blob:human" : null
    );
    vi.mocked(builtinReachable).mockResolvedValue(null);

    const sources = await buildFallbackSources(word, {
      mode: "human_first",
      manifest,
      baseUrl: "https://cdn.example.com/audio",
    });
    expect(sources.map((s) => `${s.track}:${s.kind}`)).toEqual([
      "human:cache",
      "human:cdn",
      "kokoro:tts",
    ]);
    expect(sources[0].target).toBe("blob:human");
    expect(getCachedAudioUrl).toHaveBeenCalledWith("us:human:c4_0001");
    expect(getCachedAudioUrl).toHaveBeenCalledWith("us:kokoro:c4_0001");
  });

  it("该词无真人录音：无缝回退统一轨（不产生 human 音源）", async () => {
    const word = {
      ...makeWord("c4_9999", "absent"),
      deckId: "legacy_misc",
      audioFileUs: "c4_9999_111111.mp3",
    };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(
      "/static/audio/builtin/us/c4_9999_111111.mp3"
    );

    const sources = await buildFallbackSources(word, {
      mode: "human_first",
      manifest,
      baseUrl: "https://cdn.example.com/audio",
    });
    expect(sources.map((s) => `${s.track}:${s.kind}`)).toEqual([
      "kokoro:builtin",
      "kokoro:tts",
    ]);
  });

  it("英音请求只取英音真人轨，不串用美音真人录音", async () => {
    const word = { ...makeWord("c4_0001", "government"), deckId: "legacy_misc" };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(null);

    const sources = await buildFallbackSources(word, {
      accent: "uk",
      mode: "human_first",
      manifest,
      baseUrl: "https://cdn.example.com/audio",
    });
    expect(sources.some((s) => s.track === "human")).toBe(false);
    expect(getCachedAudioUrl).toHaveBeenCalledWith("uk:kokoro:c4_0001");
  });

  it("清单为空（未部署）时无报错地回退 TTS", async () => {
    const word = { ...makeWord("c4_0001", "government"), deckId: "legacy_misc" };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(null);

    const sources = await buildFallbackSources(word, {
      mode: "human_first",
      manifest: null,
      baseUrl: "",
    });
    expect(sources.map((s) => s.kind)).toEqual(["tts"]);
  });
});

describe("buildFallbackSources · 原生慢速复听轨（kokoro_slow）", () => {
  beforeEach(() => {
    vi.mocked(getCachedAudioUrl).mockReset();
    vi.mocked(builtinReachable).mockReset();
    vi.mocked(cacheRemoteAudio).mockReset();
  });

  it("按 缓存 → 内置 slow → CDN 慢速 构建，轨道路由 kokoro_slow，不混入 TTS", async () => {
    const word = {
      ...makeWord("c100_0001", "government"),
      audioFileUs: "c100_0001_a9f3c2.mp3",
      audioFileUsSlow: "c100_0001_bb11cc.mp3",
      audioUrlUsSlow: "https://cdn/x/us/slow/c100_0001_bb11cc.mp3",
    };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(
      "/static/audio/builtin/us/slow/c100_0001_bb11cc.mp3"
    );

    const sources = await buildFallbackSources(word, { accent: "us", variant: "slow" });
    expect(sources.map((s) => s.kind)).toEqual(["builtin", "cdn"]);
    expect(sources.every((s) => s.track === "kokoro_slow")).toBe(true);
    expect(getCachedAudioUrl).toHaveBeenCalledWith("us:kokoro_slow:c100_0001");
    expect(builtinReachable).toHaveBeenCalledWith("c100_0001_bb11cc.mp3", "us", "slow");
    expect(sources[0].target).toBe("/static/audio/builtin/us/slow/c100_0001_bb11cc.mp3");
    expect(sources[1].target).toBe("https://cdn/x/us/slow/c100_0001_bb11cc.mp3");
  });

  it("已下载慢速离线包时优先命中缓存 Key", async () => {
    const word = {
      ...makeWord("c100_0001", "government"),
      audioFileUsSlow: "c100_0001_bb11cc.mp3",
    };
    vi.mocked(getCachedAudioUrl).mockImplementation(async (key) =>
      key === "us:kokoro_slow:c100_0001" ? "blob:slow-cache" : null
    );
    vi.mocked(builtinReachable).mockResolvedValue(null);

    const sources = await buildFallbackSources(word, { accent: "us", variant: "slow" });
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({
      kind: "cache",
      target: "blob:slow-cache",
      track: "kokoro_slow",
      cacheKey: "us:kokoro_slow:c100_0001",
    });
  });

  it("没有慢速字段时返回空列表，由播放层降速兜底", async () => {
    const word = makeWord("c100_0002", "system");
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);

    const sources = await buildFallbackSources(word, { variant: "slow" });
    expect(sources).toEqual([]);
    expect(builtinReachable).not.toHaveBeenCalled();
  });
});

describe("prefetchWordAudio", () => {
  beforeEach(() => {
    vi.mocked(getCachedAudioUrl).mockReset();
    vi.mocked(builtinReachable).mockReset();
    vi.mocked(cacheRemoteAudio).mockReset();
  });

  it("human_first 且有真人录音时预取真人轨并写入 human 缓存 Key", async () => {
    const word = makeWord("c4_0001", "government");
    await prefetchWordAudio(word, "us", {
      mode: "human_first",
      manifest,
      baseUrl: "https://cdn.example.com/audio",
    });
    expect(vi.mocked(cacheRemoteAudio)).toHaveBeenCalledWith(
      "https://cdn.example.com/audio/human/us/c4_0001_ab12cd.mp3",
      "us:human:c4_0001"
    );
  });

  it("unified 模式预取 Kokoro 轨 CDN 到 kokoro 缓存 Key", async () => {
    const word = {
      ...makeWord("c4_0001", "government"),
      audioUrlUs: "https://cdn.example.com/kokoro/c4_0001_ff0000.mp3",
    };
    await prefetchWordAudio(word, "us", { mode: "unified" });
    expect(vi.mocked(cacheRemoteAudio)).toHaveBeenCalledWith(
      "https://cdn.example.com/kokoro/c4_0001_ff0000.mp3",
      "us:kokoro:c4_0001"
    );
  });

  it("相对 audioUrl 预取时拼上镜像/CDN Base（修复每组上百个无效请求）", async () => {
    const word = {
      ...makeWord("abuse", "abuse"),
      id: "abuse",
      deckId: "cet4_core",
      audioFileUs: "abuse_cdbdc5.mp3",
      audioHashUs: "cdbdc5",
      audioUrlUs: "kokoro/cet4_full/us/abuse_cdbdc5.mp3",
    };
    await prefetchWordAudio(word, "us", {
      mode: "unified",
      baseUrl: "https://cdn.example.com/audio/",
    });
    expect(vi.mocked(cacheRemoteAudio)).toHaveBeenCalledWith(
      "https://cdn.example.com/audio/kokoro/cet4_full/us/abuse_cdbdc5.mp3",
      "us:kokoro:abuse"
    );
  });

  it("相对 audioUrl 但未配置 Base 时跳过预取，不发相对路径请求", async () => {
    const word = {
      ...makeWord("abuse", "abuse"),
      id: "abuse",
      deckId: "cet4_core",
      audioFileUs: "abuse_cdbdc5.mp3",
      audioHashUs: "cdbdc5",
      audioUrlUs: "kokoro/cet4_full/us/abuse_cdbdc5.mp3",
    };
    await prefetchWordAudio(word, "us", { mode: "unified", baseUrl: "" });
    expect(vi.mocked(cacheRemoteAudio)).not.toHaveBeenCalled();
  });
});
