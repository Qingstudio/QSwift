import { describe, expect, it } from "vitest";
import {
  DEFAULT_DOUBLE_READ,
  DEFAULT_READ_GAP_MS,
  DEFAULT_SPEECH_RATE,
  READ_GAP_MS_STEPS,
  SLOW_FALLBACK_RATE,
  SPEECH_RATE_STEPS,
  doubleReadFromSettings,
  normalizeReadGapMs,
  normalizeSpeechRate,
  readGapLabel,
  readGapMsFromSettings,
  resolveSlowRepeatRate,
  resolveWordPlaybackRate,
  slowFallbackRate,
  speechRateFromSettings,
  speechRateLabel,
} from "../../src/utils/speechRate";
import { createDefaultStorageRoot } from "../../src/core/storage";

describe("语速档位（speechRate）", () => {
  it("默认 0.85×、双读开启、留白 0.9s", () => {
    expect(SPEECH_RATE_STEPS).toEqual([0.75, 0.85, 0.95, 1.0]);
    expect(DEFAULT_SPEECH_RATE).toBe(0.85);
    expect(DEFAULT_DOUBLE_READ).toBe(true);
    expect(READ_GAP_MS_STEPS).toEqual([600, 900, 1200]);
    expect(DEFAULT_READ_GAP_MS).toBe(900);

    const root = createDefaultStorageRoot("dev", 1);
    expect(root.settings.speechRate).toBe(0.85);
    expect(root.settings.doubleRead).toBe(true);
    expect(root.settings.readGapMs).toBe(900);
  });

  it("非法/缺省值回落到默认档，不抛错", () => {
    expect(normalizeSpeechRate(undefined)).toBe(0.85);
    expect(normalizeSpeechRate(0.5)).toBe(0.85);
    expect(normalizeSpeechRate("0.75")).toBe(0.85);
    expect(normalizeSpeechRate(0.75)).toBe(0.75);
    expect(normalizeSpeechRate(1)).toBe(1.0);

    expect(normalizeReadGapMs(undefined)).toBe(900);
    expect(normalizeReadGapMs(9999)).toBe(900);
    expect(normalizeReadGapMs(1200)).toBe(1200);
  });

  it("从设置读取时旧数据（无字段）落到默认值", () => {
    const legacy = { settings: {} } as unknown as Parameters<typeof speechRateFromSettings>[0];
    expect(speechRateFromSettings(legacy)).toBe(0.85);
    expect(doubleReadFromSettings(legacy)).toBe(true);
    expect(readGapMsFromSettings(legacy)).toBe(900);
    expect(doubleReadFromSettings({ doubleRead: false } as typeof legacy)).toBe(false);
  });

  it("标签格式", () => {
    expect(speechRateLabel(0.75)).toBe("0.75×");
    expect(speechRateLabel(0.85)).toBe("0.85×");
    expect(speechRateLabel(1)).toBe("1.0×");
    expect(readGapLabel(900)).toBe("0.9s");
  });

  it("慢速兜底倍速：常规降到 0.78×，用户本就 0.75× 时不再叠加", () => {
    expect(slowFallbackRate(1.0)).toBe(SLOW_FALLBACK_RATE);
    expect(slowFallbackRate(0.85)).toBe(SLOW_FALLBACK_RATE);
    expect(slowFallbackRate(0.95)).toBe(SLOW_FALLBACK_RATE);
    expect(slowFallbackRate(0.75)).toBe(0.75);
  });

  it("英音 normal 烤入慢轨：默认 0.85 档以 1× 播放，避免双重放慢", () => {
    expect(resolveWordPlaybackRate("uk", "normal", 0.85)).toBe(1);
    expect(resolveWordPlaybackRate("uk", "normal", undefined)).toBe(1);
    // 用户显式选择其他档位仍生效
    expect(resolveWordPlaybackRate("uk", "normal", 0.75)).toBe(0.75);
    expect(resolveWordPlaybackRate("uk", "normal", 0.95)).toBe(0.95);
    expect(resolveWordPlaybackRate("uk", "normal", 1)).toBe(1);
  });

  it("美音与 slow 变体不受英音烤入规则影响", () => {
    expect(resolveWordPlaybackRate("us", "normal", 0.85)).toBe(0.85);
    expect(resolveWordPlaybackRate(undefined, "normal", 0.85)).toBe(0.85);
    expect(resolveWordPlaybackRate("uk", "slow", 0.85)).toBe(0.85);
    expect(resolveWordPlaybackRate("uk", "slow", 1)).toBe(1);
  });

  it("英音慢速复听兜底不再二次拉伸烤入慢音（1×），美音保持 0.78 策略", () => {
    expect(resolveSlowRepeatRate("uk", 0.85)).toBe(1);
    expect(resolveSlowRepeatRate("uk", 1)).toBe(1);
    expect(resolveSlowRepeatRate("us", 0.85)).toBe(SLOW_FALLBACK_RATE);
    expect(resolveSlowRepeatRate(undefined, 0.75)).toBe(0.75);
  });
});
