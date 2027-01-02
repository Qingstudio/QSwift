import type { TimingTelemetry } from "./types";
import { TELEMETRY_RING_SIZE } from "./types";

const REF_LETTERS = 5;
const MIN_FACTOR = 0.88;
const MAX_FACTOR = 1.38;

const COLD_START_MS = 3600;
const MIN_THRESHOLD_MS = 2400;
const MAX_THRESHOLD_MS = 4800;
const MIN_VALID_ELAPSED_MS = 200;
const MAX_VALID_ELAPSED_MS = 8500;
const MIN_SAMPLES_FOR_P72 = 15;
const P72_PERCENTILE = 72;

export function countEnglishLetters(word: string): number {
  return word.replace(/[^a-zA-Z]/g, "").length;
}

/** 以 5 字母为 1.0x，钳制在 [0.88, 1.38] */
export function lengthNormalizationFactor(word: string): number {
  const len = Math.max(1, countEnglishLetters(word));
  const raw = len / REF_LETTERS;
  return Math.max(MIN_FACTOR, Math.min(MAX_FACTOR, raw));
}

export function normalizeElapsedMs(elapsedMs: number, word: string): number {
  return elapsedMs / lengthNormalizationFactor(word);
}

export function pushNormalizedSample(
  telemetry: TimingTelemetry,
  elapsedMs: number,
  word: string
): TimingTelemetry {
  if (elapsedMs <= MIN_VALID_ELAPSED_MS || elapsedMs > MAX_VALID_ELAPSED_MS) {
    return telemetry;
  }
  const normalized = normalizeElapsedMs(elapsedMs, word);
  const samples = telemetry.samples.slice();
  samples[telemetry.head] = normalized;
  const head = (telemetry.head + 1) % TELEMETRY_RING_SIZE;
  return {
    samples,
    head,
    count: Math.min(TELEMETRY_RING_SIZE, telemetry.count + 1),
  };
}

function collectValidNormalized(telemetry: TimingTelemetry): number[] {
  const n = telemetry.count;
  if (n === 0) {
    return [];
  }
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const idx =
      n < TELEMETRY_RING_SIZE
        ? i
        : (telemetry.head + i) % TELEMETRY_RING_SIZE;
    const v = telemetry.samples[idx];
    if (v > 0) {
      out.push(v);
    }
  }
  return out;
}

/** 线性插值分位数（p ∈ [0, 100]） */
export function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) {
    return COLD_START_MS;
  }
  if (sortedAsc.length === 1) {
    return sortedAsc[0];
  }
  const rank = (sortedAsc.length - 1) * (p / 100);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) {
    return sortedAsc[lo];
  }
  const w = rank - lo;
  return sortedAsc[lo] * (1 - w) + sortedAsc[hi] * w;
}

function p72NormalizedBaseline(telemetry: TimingTelemetry): number {
  const vals = collectValidNormalized(telemetry);
  if (vals.length < MIN_SAMPLES_FOR_P72) {
    return COLD_START_MS;
  }
  const sorted = [...vals].sort((a, b) => a - b);
  return percentile(sorted, P72_PERCENTILE);
}

/** 词级阈值：样本不足 15 条用冷启动 3600ms；否则 P72×词长因子并钳制 [2400, 4800] */
export function computeDynamicThresholdMs(
  telemetry: TimingTelemetry,
  word: string
): number {
  const factor = lengthNormalizationFactor(word);
  const normalizedBase = p72NormalizedBaseline(telemetry);
  const raw = normalizedBase * factor;
  return Math.max(MIN_THRESHOLD_MS, Math.min(MAX_THRESHOLD_MS, raw));
}