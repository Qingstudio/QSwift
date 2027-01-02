import { describe, expect, it } from "vitest";
import {
  audioCacheKey,
  packCacheKey,
  parseAudioCacheKey,
  trackOrderForMode,
} from "../../src/adapters/audio/audioCacheKeys";

describe("双轨缓存 Key 隔离", () => {
  it("同一 wordId 的美音/英音、真人/统一轨道互不覆盖", () => {
    const keys = [
      audioCacheKey("us", "human", "c4_0001"),
      audioCacheKey("us", "kokoro", "c4_0001"),
      audioCacheKey("uk", "human", "c4_0001"),
      audioCacheKey("uk", "kokoro", "c4_0001"),
    ];
    expect(keys).toEqual([
      "us:human:c4_0001",
      "us:kokoro:c4_0001",
      "uk:human:c4_0001",
      "uk:kokoro:c4_0001",
    ]);
    expect(new Set(keys).size).toBe(4);
  });

  it("wordId 可包含冒号时仍能正确解析", () => {
    expect(parseAudioCacheKey("us:human:c4_0001")).toEqual({
      accent: "us",
      track: "human",
      wordId: "c4_0001",
    });
    expect(parseAudioCacheKey("uk:kokoro:a:b")).toEqual({
      accent: "uk",
      track: "kokoro",
      wordId: "a:b",
    });
    expect(parseAudioCacheKey("fr:human:x")).toBeNull();
    expect(parseAudioCacheKey("us:tts:x")).toBeNull();
    expect(parseAudioCacheKey("us:human")).toBeNull();
  });

  it("原生慢速复听轨使用独立缓存 Key，与常速/真人轨互不覆盖", () => {
    expect(audioCacheKey("us", "kokoro_slow", "c4_0001")).toBe("us:kokoro_slow:c4_0001");
    expect(parseAudioCacheKey("uk:kokoro_slow:c4_0001")).toEqual({
      accent: "uk",
      track: "kokoro_slow",
      wordId: "c4_0001",
    });
    expect(packCacheKey("cet4_full", "us", "kokoro_slow")).toBe("cet4_full:us:kokoro_slow");
  });

  it("按音源模式给出轨道顺序", () => {
    expect(trackOrderForMode("unified")).toEqual(["kokoro"]);
    expect(trackOrderForMode("human_first")).toEqual(["human", "kokoro"]);
  });

  it("离线包缓存 Key 为 packId:accent:track", () => {
    expect(packCacheKey("cet4_core", "us", "human")).toBe("cet4_core:us:human");
  });
});
