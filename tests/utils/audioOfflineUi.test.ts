import { describe, expect, it } from "vitest";
import {
  describeInstallPhase,
  describeManifestStatus,
  formatMegabytes,
  installProgressText,
  packDisplayTitle,
} from "../../src/utils/audioOfflineUi";
import { allocatePackGroups } from "../../src/utils/audioOfflineUiGroup";
import type { ManifestPack } from "../../src/adapters/audio/audioManifest";
import type { InstalledPackMeta } from "../../src/adapters/audio/offlineMeta";

function pack(partial: Partial<ManifestPack>): ManifestPack {
  return {
    packId: "cet4_core",
    accent: "us",
    track: "kokoro",
    wordCount: 1800,
    fileCount: 1800,
    expectedWordCount: 1800,
    complete: true,
    byteSize: Math.round(7.1 * 1024 * 1024),
    sha256: "a".repeat(64),
    url: "audio_cet4_core_us_kokoro.zip",
    ...partial,
  };
}

describe("离线语音包展示文案", () => {
  it("包标题按 美音/英音 × 统一包/真人增强包 + 体积 展示", () => {
    expect(packDisplayTitle(pack({}))).toBe("美音统一包 · 7.1 MB");
    expect(
      packDisplayTitle(
        pack({ accent: "uk", track: "human", byteSize: Math.round(5.8 * 1024 * 1024) })
      )
    ).toBe("英音真人增强包 · 5.8 MB");
    expect(packDisplayTitle(pack({ track: "kokoro_slow" }))).toBe("美音慢速复听包 · 7.1 MB");
    expect(formatMegabytes(0)).toBe("0.0 MB");
  });

  it("清单状态与安装阶段有明确中文提示", () => {
    expect(describeManifestStatus("unconfigured", "")).toContain("镜像地址");
    expect(describeManifestStatus("ready", "")).toBe("");
    expect(describeManifestStatus("missing", "x")).toContain("x");
    expect(describeInstallPhase("extracting")).toBe("解压写入中");
    expect(installProgressText("fetching", 42)).toBe("下载中 42%");
    expect(installProgressText("fetching", -1)).toBe("下载中…");
  });
});

describe("allocatePackGroups", () => {
  const installedMeta = (key: string, sha256: string): InstalledPackMeta => ({
    key,
    packId: "cet4_core",
    accent: "us",
    track: "human",
    wordCount: 2,
    byteSize: 100,
    sha256,
    installedAt: 1,
    cacheKeys: [],
  });

  it("按词书分组，当前口音与当前模式轨道排前，标记已安装/需更新", () => {
    const packs = [
      pack({ packId: "cet6_inc", accent: "uk", track: "kokoro", url: "x1.zip" }),
      pack({ packId: "cet4_core", accent: "uk", track: "human", url: "x2.zip" }),
      pack({ packId: "cet4_core", accent: "us", track: "human", url: "x3.zip" }),
      pack({ packId: "cet4_core", accent: "us", track: "kokoro", url: "x4.zip" }),
    ];
    const groups = allocatePackGroups({
      packs,
      installed: {
        "cet4_core:us:kokoro": installedMeta("cet4_core:us:kokoro", "b".repeat(64)),
        "cet4_core:us:human": installedMeta("cet4_core:us:human", "a".repeat(64)),
      },
      installs: {},
      deckOrder: new Map([
        ["cet4_core", 0],
        ["cet6_inc", 1],
      ]),
      deckName: new Map([
        ["cet4_core", "CET-4 核心高频"],
        ["cet6_inc", "CET-6 进阶增量"],
      ]),
      preferredAccent: "us",
      mode: "human_first",
    });

    expect(groups.map((g) => g.packId)).toEqual(["cet4_core", "cet6_inc"]);
    expect(groups[0].deckName).toBe("CET-4 核心高频");
    expect(groups[0].rows.map((r) => r.key)).toEqual([
      "cet4_core:us:human",
      "cet4_core:us:kokoro",
      "cet4_core:uk:human",
    ]);
    const humanRow = groups[0].rows[0];
    expect(humanRow.title).toBe("美音真人增强包 · 7.1 MB");
    expect(humanRow.subtitle).toBe("CET-4 核心高频 · 1800 词");
    expect(humanRow.installed).toBe(true);
    expect(humanRow.outdated).toBe(false);
    // kokoro 已安装但 sha 不一致 → 需更新
    const kokoroRow = groups[0].rows[1];
    expect(kokoroRow.installed).toBe(true);
    expect(kokoroRow.outdated).toBe(true);
    const ukRow = groups[0].rows[2];
    expect(ukRow.installed).toBe(false);
    expect(ukRow.outdated).toBe(false);
    expect(ukRow.subtitle).toBe("CET-4 核心高频 · 1800 词");
  });

  it("部分收录的包在副标题标注「部分收录」", () => {
    const groups = allocatePackGroups({
      packs: [pack({ complete: false, wordCount: 20, expectedWordCount: 1800 })],
      installed: {},
      installs: {},
      deckOrder: new Map([["cet4_core", 0]]),
      deckName: new Map([["cet4_core", "CET-4 核心高频"]]),
      preferredAccent: "us",
      mode: "unified",
    });
    expect(groups[0].rows[0].subtitle).toBe("CET-4 核心高频 · 20 词 · 部分收录");
  });

  it("四六级美/英音统一包标记为已内置（无需下载），真人增强包仍可下载", () => {
    const groups = allocatePackGroups({
      packs: [
        pack({ packId: "cet4_full", accent: "us", track: "kokoro", url: "b1.zip" }),
        pack({ packId: "cet4_full", accent: "uk", track: "kokoro", url: "b2.zip" }),
        pack({ packId: "cet4_full", accent: "us", track: "human", url: "b4.zip" }),
        pack({ packId: "cet6_inc", accent: "us", track: "kokoro", url: "b3.zip" }),
      ],
      installed: {},
      installs: {},
      deckOrder: new Map([
        ["cet4_full", 0],
        ["cet6_inc", 1],
      ]),
      deckName: new Map([
        ["cet4_full", "CET-4 全量"],
        ["cet6_inc", "CET-6 进阶增量"],
      ]),
      preferredAccent: "us",
      mode: "unified",
    });
    expect(groups[0].rows.find((r) => r.key === "cet4_full:us:kokoro")?.builtin).toBe(true);
    expect(groups[0].rows.find((r) => r.key === "cet4_full:uk:kokoro")?.builtin).toBe(true);
    expect(groups[0].rows.find((r) => r.key === "cet4_full:us:human")?.builtin).toBe(false);
    expect(groups[1].rows.find((r) => r.key === "cet6_inc:us:kokoro")?.builtin).toBe(true);
  });
});
