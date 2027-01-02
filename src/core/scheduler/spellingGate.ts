import type { WordProgress as StoredWordProgress } from "../types";
import {
  confirmPool1Graduation,
  cooldownMsForStep,
} from "./ladder";
import { normalizeLegacyProgress } from "./types";

export type SpellingGateOutcome = "pass" | "fail" | "skip";

export interface SpellingMaskSlot {
  index: number;
  expected: string;
}

export interface SpellingMask {
  normalized: string;
  fixedIndices: number[];
  masked: SpellingMaskSlot[];
  hintLetters: string[];
}

const VOWEL = /[aeiouy]/i;

function lettersOnly(word: string): string {
  return word.replace(/[^a-zA-Z]/g, "");
}

function pickMaskedIndices(chars: string[]): number[] {
  const len = chars.length;
  if (len <= 1) {
    return [];
  }
  const interior: number[] = [];
  if (len <= 3) {
    for (let i = 1; i < len; i++) {
      interior.push(i);
    }
  } else {
    for (let i = 1; i < len - 1; i++) {
      interior.push(i);
    }
  }
  const vowels = interior.filter((i) => VOWEL.test(chars[i]!));
  const consonants = interior.filter((i) => !VOWEL.test(chars[i]!));
  const want = Math.min(4, Math.max(2, Math.min(interior.length, 2 + Math.floor(len / 4))));
  const picked: number[] = [];
  for (const pool of [vowels, consonants]) {
    for (const i of pool) {
      if (picked.length >= want) {
        break;
      }
      if (!picked.includes(i)) {
        picked.push(i);
      }
    }
  }
  return picked.sort((a, b) => a - b);
}

function shuffleLetters(letters: string[], seed: string): string[] {
  const out = [...letters];
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  for (let i = out.length - 1; i > 0; i--) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function buildSpellingMask(word: string): SpellingMask {
  const normalized = lettersOnly(word).toLowerCase();
  const chars = normalized.split("");
  const maskedIdx = pickMaskedIndices(chars);
  const fixedIndices: number[] = [];
  if (chars.length > 0) {
    fixedIndices.push(0);
    if (chars.length > 3) {
      fixedIndices.push(chars.length - 1);
    }
  }
  const masked: SpellingMaskSlot[] = maskedIdx.map((index) => ({
    index,
    expected: chars[index]!,
  }));
  const needed = new Set(masked.map((m) => m.expected));
  const distractors: string[] = [];
  for (const ch of "abcdefghijklmnopqrstuvwxyz") {
    if (distractors.length >= 4) {
      break;
    }
    if (!needed.has(ch)) {
      distractors.push(ch);
    }
  }
  const hintLetters = shuffleLetters([...needed, ...distractors], normalized);
  return { normalized, fixedIndices, masked, hintLetters };
}

export function normalizeSpellingInput(input: string): string {
  return lettersOnly(input.trim()).toLowerCase();
}

export function verifySpellingAnswer(word: string, input: string): boolean {
  const target = lettersOnly(word).toLowerCase();
  if (!target) {
    return false;
  }
  return normalizeSpellingInput(input) === target;
}

export function verifyMaskedFills(mask: SpellingMask, fills: Record<number, string>): boolean {
  for (const slot of mask.masked) {
    const ch = fills[slot.index]?.toLowerCase();
    if (!ch || ch !== slot.expected) {
      return false;
    }
  }
  return mask.masked.length > 0;
}

/** 拼写门禁结算：通过写入 Pool 1；失败/跳过按 SLOW_HIT 保留 Pool 2 */
export function settleSpellingGate(
  raw: StoredWordProgress,
  outcome: SpellingGateOutcome,
  now: number
): StoredWordProgress {
  const p = normalizeLegacyProgress(raw)!;
  if (outcome === "pass") {
    const graduated = confirmPool1Graduation({ ...p, validHits: 2 }, now);
    return { ...graduated, step: 3, longReviewStage: 3 };
  }
  const full = cooldownMsForStep(p.step);
  const wait = cooldownMsForStep(p.step, 0.6);
  return {
    ...p,
    pool: 2,
    validHits: 1,
    fastStreak: 0,
    lastValidHitAt: now + wait - full,
    lastPracticedAt: now,
    updatedAt: now,
  };
}