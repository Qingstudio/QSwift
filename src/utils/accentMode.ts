import type { StorageRoot } from "@/core/types";
import type { PhoneticSystem } from "./pronunciation";

export interface AccentLock {
  /** 当前卡片实例唯一键；键变化代表进入新卡片 */
  cardKey: string;
  accent: PhoneticSystem;
}

export type RandomSource = () => number;

export interface ResolveCardAccentInput {
  /** 全局固定口音（randomAccent 关闭时使用） */
  baseAccent: PhoneticSystem;
  /** 是否开启随机口音模式 */
  randomAccent: boolean;
  /** 当前卡片唯一键 */
  cardKey: string;
  /** 上一张卡片锁定的口音记录 */
  locked: AccentLock | null;
  /** 可注入随机源，便于测试 */
  rng?: RandomSource;
}

export interface CardAccentDecision {
  accent: PhoneticSystem;
  /** 下一份锁定记录；固定口音模式返回 null */
  lock: AccentLock | null;
  changed: boolean;
}

export function isRandomAccentEnabled(
  settings?: Pick<StorageRoot["settings"], "randomAccent"> | null
): boolean {
  return settings?.randomAccent === true;
}

/** 50/50 随机选择美音/英音 */
export function pickRandomAccent(rng: RandomSource = Math.random): PhoneticSystem {
  return rng() < 0.5 ? "uk" : "us";
}

/**
 * 确定性单卡口音锁定：
 * - 关闭随机时始终返回全局固定口音；
 * - 开启随机时同一 cardKey 复用已锁定口音（重听不乱跳），新 cardKey 重新 50/50 决策。
 */
export function resolveCardAccent(
  input: ResolveCardAccentInput
): CardAccentDecision {
  if (!input.randomAccent) {
    return {
      accent: input.baseAccent,
      lock: null,
      changed: input.locked !== null,
    };
  }

  if (input.locked && input.locked.cardKey === input.cardKey) {
    return {
      accent: input.locked.accent,
      lock: input.locked,
      changed: false,
    };
  }

  const accent = pickRandomAccent(input.rng);
  return {
    accent,
    lock: { cardKey: input.cardKey, accent },
    changed: true,
  };
}
