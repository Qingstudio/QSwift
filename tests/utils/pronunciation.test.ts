import { describe, expect, it, vi } from "vitest";
import { makeWord } from "../core/helpers";
import { displayIpa } from "../../src/utils/pronunciation";

vi.mock("../../src/adapters/audio/cache", () => ({
  getCachedAudioUrl: vi.fn(),
  getCachedPlayableUrl: vi.fn(),
  builtinReachable: vi.fn(),
  downloadToCache: vi.fn(),
  cacheRemoteAudio: vi.fn(),
}));

import {
  builtinReachable,
  getCachedAudioUrl,
} from "../../src/adapters/audio/cache";
import { buildFallbackSources } from "../../src/adapters/audio/fallback";

describe("pronunciation", () => {
  it("音标展示严格按口音取字段，旧数据缺失时回退 ipa", () => {
    const word = {
      ...makeWord("x1", "hello"),
      ipa: "/həˈloʊ/",
      ipaUs: "/həˈloʊ/",
      ipaUk: "/həˈləʊ/",
    };
    expect(displayIpa(word, "us")).toBe("/həˈloʊ/");
    expect(displayIpa(word, "uk")).toBe("/həˈləʊ/");

    const legacy = { ...makeWord("x2", "hello"), ipa: "/həˈloʊ/" };
    expect(displayIpa(legacy, "us")).toBe("/həˈloʊ/");
    expect(displayIpa(legacy, "uk")).toBe("/həˈloʊ/");
  });

  it("英式设置走英音 mp3 降级链", async () => {
    const both = {
      ...makeWord("c100_0001", "government"),
      audioFileUs: "c100_0001_a9f3c2.mp3",
      audioFileUk: "c100_0001_b1b2c3.mp3",
    };
    vi.mocked(getCachedAudioUrl).mockResolvedValue(null);
    vi.mocked(builtinReachable).mockResolvedValue(
      "/static/audio/builtin/uk/c100_0001_b1b2c3.mp3"
    );
    const sources = await buildFallbackSources(both, { accent: "uk" });
    expect(sources.map((s) => s.kind)).toEqual(["builtin", "tts"]);
    expect(getCachedAudioUrl).toHaveBeenCalledWith("uk:kokoro:c100_0001");
    expect(builtinReachable).toHaveBeenCalledWith(
      "c100_0001_b1b2c3.mp3",
      "uk"
    );
  });
});
