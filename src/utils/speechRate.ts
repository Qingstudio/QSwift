import type { StorageRoot } from "@/core/types";

/**
 * 单词朗读语速（A 方案）：全局可调档位，默认 0.85× 让单词读得不赶。
 * 慢速复听（B 方案原生慢速轨）不叠加这个倍率，始终以 1× 播放慢速音频。
 */
export const SPEECH_RATE_STEPS = [0.75, 0.85, 0.95, 1.0] as const;
export type SpeechRate = (typeof SPEECH_RATE_STEPS)[number];
export const DEFAULT_SPEECH_RATE: SpeechRate = 0.85;

/** 双读中间留给用户跟读的留白档位（毫秒） */
export const READ_GAP_MS_STEPS = [600, 900, 1200] as const;
export type ReadGapMs = (typeof READ_GAP_MS_STEPS)[number];
export const DEFAULT_READ_GAP_MS: ReadGapMs = 900;

/** 双读（常速 + 慢速复听）默认开启 */
export const DEFAULT_DOUBLE_READ = true;

/**
 * 没有原生慢速轨时，用常速音频降速兜底（保留音高）。
 * 走到 0.78× 附近既能明显变慢，又不会因为低码率 mp3 拉伸产生金属感。
 */
export const SLOW_FALLBACK_RATE = 0.78;

export function normalizeSpeechRate(value: unknown): SpeechRate {
  return (SPEECH_RATE_STEPS as readonly number[]).includes(value as number)
    ? (value as SpeechRate)
    : DEFAULT_SPEECH_RATE;
}

export function normalizeReadGapMs(value: unknown): ReadGapMs {
  return (READ_GAP_MS_STEPS as readonly number[]).includes(value as number)
    ? (value as ReadGapMs)
    : DEFAULT_READ_GAP_MS;
}

export function speechRateFromSettings(
  settings: StorageRoot["settings"] | undefined
): SpeechRate {
  return normalizeSpeechRate(settings?.speechRate);
}

export function readGapMsFromSettings(
  settings: StorageRoot["settings"] | undefined
): ReadGapMs {
  return normalizeReadGapMs(settings?.readGapMs);
}

export function doubleReadFromSettings(
  settings: StorageRoot["settings"] | undefined
): boolean {
  return settings?.doubleRead !== false;
}

/** 例：0.85 → "0.85×"，1 → "1.0×" */
export function speechRateLabel(rate: number): string {
  return rate >= 1 ? "1.0×" : `${rate}×`;
}

/** 例：900 → "0.9s" */
export function readGapLabel(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** 慢速步走「常速音源降速兜底」时使用的倍速 */
export function slowFallbackRate(speechRate: number): number {
  const rate = normalizeSpeechRate(speechRate);
  return rate <= 0.75 ? 0.75 : SLOW_FALLBACK_RATE;
}

/**
 * 单词播放层最终使用的倍速。
 *
 * 英音默认轨已按学习者语速（Kokoro speed=0.85）烤入 mp3（见
 * pipeline/audio/synth_challenge_100.py 全量英音慢化），因此当全局语速停留在
 * 默认档 0.85 时，英音 normal 轨以 1× 播放，避免"烤入 0.85 × 播放 0.85"
 * 双重放慢；用户显式选择其他档位（0.75 / 0.95 / 1.0）时仍尊重其倍速。
 *
 * 美音与未烤入慢化的音源保持原行为；slow 变体（原生慢轨/降速兜底）由其自身
 * 链路决定倍速，本函数不改动。
 */
export function resolveWordPlaybackRate(
  accent: "us" | "uk" | undefined,
  variant: "normal" | "slow" | undefined,
  configuredRate: number | undefined
): number | undefined {
  if (variant === "slow") {
    return configuredRate;
  }
  if (
    accent === "uk" &&
    (configuredRate === undefined || configuredRate === DEFAULT_SPEECH_RATE)
  ) {
    return 1;
  }
  return configuredRate;
}

/**
 * 双读「慢速复听」步在缺少原生慢轨时的降速兜底倍率。
 *
 * 英音 normal 资产已按 0.85 学习者语速烤入，再叠加 0.78 保音高拉伸会得到
 * 约 0.66× 的双重放慢并产生金属感；因此英音兜底直接以 1× 播放烤入慢音。
 * 美音仍按原策略（用户本就 0.75× 时不重复降速，否则 0.78×）。
 */
export function resolveSlowRepeatRate(
  accent: "us" | "uk" | undefined,
  speechRate: number
): number {
  if (accent === "uk") {
    return 1;
  }
  return slowFallbackRate(speechRate);
}
