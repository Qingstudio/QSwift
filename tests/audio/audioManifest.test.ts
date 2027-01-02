import { describe, expect, it } from "vitest";
import {
  buildHumanAudioUrl,
  buildManifestUrl,
  buildPackDownloadUrl,
  findManifestPack,
  getHumanAttribution,
  joinBaseUrl,
  parseAudioManifest,
  resolveManifestState,
  setActiveAudioManifest,
  getActiveHumanAttribution,
  type AudioManifest,
} from "../../src/adapters/audio/audioManifest";

const SHA = "a".repeat(64);

function rawManifest() {
  return {
    schemaVersion: 1,
    generatedAt: "2027-01-01T00:00:00+00:00",
    packs: [
      {
        packId: "cet4_core",
        accent: "us",
        track: "kokoro",
        wordCount: 1800,
        fileCount: 1800,
        expectedWordCount: 1800,
        complete: true,
        byteSize: 7440000,
        sha256: SHA,
        url: "audio_cet4_core_us_kokoro.zip",
      },
      {
        packId: "cet4_core",
        accent: "us",
        track: "human",
        wordCount: 600,
        byteSize: 1800000,
        sha256: SHA.toUpperCase(),
        url: "audio_cet4_core_us_human.zip",
      },
    ],
    humanAttribution: {
      us: {
        c4_0001: {
          file: "c4_0001_ab12cd.mp3",
          hash6: "ab12cd",
          word: "be",
          speaker: "Dvortygirl",
          sourceFile: "En-us-be.ogg",
          sourceUrl: "https://commons.wikimedia.org/wiki/File:En-us-be.ogg",
          license: "CC BY-SA 3.0",
          licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
        },
        bad: { speaker: "no file field" },
      },
      uk: {},
    },
  };
}

describe("parseAudioManifest", () => {
  it("解析合法清单：规整包的默认字段与小写 sha256", () => {
    const res = parseAudioManifest(JSON.stringify(rawManifest()));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.manifest.packs).toHaveLength(2);
    const human = res.manifest.packs[1];
    expect(human.sha256).toBe(SHA);
    expect(human.fileCount).toBe(600);
    expect(human.expectedWordCount).toBe(600);
    expect(human.complete).toBe(true);
    expect(human.track).toBe("human");
    // 缺 file 的署名条目被丢弃，其余保留
    expect(Object.keys(res.manifest.humanAttribution.us ?? {})).toEqual(["c4_0001"]);
  });

  it("非法 JSON / 非对象 / schemaVersion 不符 / packs 缺失均拒绝", () => {
    expect(parseAudioManifest("{not json").ok).toBe(false);
    expect(parseAudioManifest(42).ok).toBe(false);
    expect(parseAudioManifest({ schemaVersion: 2, packs: [] }).ok).toBe(false);
    expect(parseAudioManifest({ schemaVersion: 1 }).ok).toBe(false);
    expect(parseAudioManifest(null).ok).toBe(false);
  });

  it("过滤结构不合法的包条目与重复包", () => {
    const raw = rawManifest();
    raw.packs.push({
      packId: "cet4_core",
      accent: "us",
      track: "kokoro",
      wordCount: 1,
      byteSize: 1,
      sha256: SHA,
      url: "dup.zip",
    });
    (raw.packs as unknown[]).push({
      packId: "broken",
      accent: "fr",
      track: "human",
      url: "x.zip",
    });
    (raw.packs as unknown[]).push({
      packId: "badsha",
      accent: "us",
      track: "human",
      sha256: "xyz",
      url: "x.zip",
    });
    const res = parseAudioManifest(raw);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.manifest.packs.map((p) => p.packId)).toEqual(["cet4_core", "cet4_core"]);
  });
});

describe("resolveManifestState", () => {
  it("null/undefined → missing", () => {
    expect(resolveManifestState(null).status).toBe("missing");
    expect(resolveManifestState(undefined).manifest).toBeNull();
  });

  it("损坏内容 → invalid 且附错误信息", () => {
    const state = resolveManifestState("<html>404</html>");
    expect(state.status).toBe("invalid");
    expect(state.error).toBeTruthy();
    expect(state.manifest).toBeNull();
  });

  it("合法对象或 JSON 文本 → ready", () => {
    const a = resolveManifestState(rawManifest());
    expect(a.status).toBe("ready");
    expect(a.manifest?.packs[0].packId).toBe("cet4_core");
    const b = resolveManifestState(JSON.stringify(rawManifest()));
    expect(b.status).toBe("ready");
  });
});

describe("清单查询与 URL 拼接", () => {
  const parsed = parseAudioManifest(rawManifest());
  const manifest = parsed.ok ? parsed.manifest : (null as unknown as AudioManifest);

  it("按 packId + accent + track 查找离线包", () => {
    expect(findManifestPack(manifest, "cet4_core", "us", "human")?.url).toBe(
      "audio_cet4_core_us_human.zip"
    );
    expect(findManifestPack(manifest, "cet4_core", "uk", "human")).toBeNull();
    expect(findManifestPack(null, "cet4_core", "us", "kokoro")).toBeNull();
  });

  it("真人署名查询按口音隔离", () => {
    expect(getHumanAttribution(manifest, "us", "c4_0001")?.speaker).toBe("Dvortygirl");
    expect(getHumanAttribution(manifest, "uk", "c4_0001")).toBeNull();
    expect(getHumanAttribution(manifest, "us", "missing")).toBeNull();
  });

  it("基地址拼接兼容尾斜杠与绝对地址", () => {
    expect(joinBaseUrl("https://cdn.example.com/audio/", "a.zip")).toBe(
      "https://cdn.example.com/audio/a.zip"
    );
    expect(joinBaseUrl("https://cdn.example.com/audio", "/a.zip")).toBe(
      "https://cdn.example.com/audio/a.zip"
    );
    expect(joinBaseUrl("https://cdn.example.com", "https://other/x.zip")).toBe(
      "https://other/x.zip"
    );
    expect(buildManifestUrl("https://cdn.example.com/audio/")).toBe(
      "https://cdn.example.com/audio/audio_manifest.json"
    );
    expect(
      buildPackDownloadUrl("https://cdn.example.com/audio", {
        url: "audio_cet4_core_us_human.zip",
      })
    ).toBe("https://cdn.example.com/audio/audio_cet4_core_us_human.zip");
    expect(
      buildHumanAudioUrl("https://cdn.example.com/audio/", "us", {
        file: "c4_0001_ab12cd.mp3",
      })
    ).toBe("https://cdn.example.com/audio/human/us/c4_0001_ab12cd.mp3");
    expect(buildHumanAudioUrl("", "us", { file: "x.mp3" })).toBeNull();
  });

  it("模块级生效清单同步后可供播放链路同步读取", () => {
    setActiveAudioManifest(manifest, "https://cdn.example.com/audio/");
    expect(getActiveHumanAttribution("us", "c4_0001")?.file).toBe("c4_0001_ab12cd.mp3");
    expect(getActiveHumanAttribution("uk", "c4_0001")).toBeNull();
    setActiveAudioManifest(null, "");
    expect(getActiveHumanAttribution("us", "c4_0001")).toBeNull();
  });
});
