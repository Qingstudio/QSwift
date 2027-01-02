/**
 * 单词朗读节奏（C 方案）：
 * 预备 0.3s → 常速 → 跟读留白 → 慢速复听 → 0.4s 尾留白。
 * 双读时新词先慢后常（先听清），已学过的词先常后慢（先验证再确认）。
 * 这里只放纯逻辑（可单测），真实播放/定时由 adapters/audio 注入。
 */

export type ReadingStepKind = "normal" | "slow";

export interface ReadingStep {
  kind: ReadingStepKind;
  /** 播放倍速：常速步 = 用户语速档位；慢速步 = 1（原生慢速轨自身已放慢，缺失时由播放层降速兜底） */
  rate: number;
}

export interface ReadingPlan {
  preRollMs: number;
  steps: ReadingStep[];
  gapMs: number;
  tailMs: number;
}

export type ReadingPhase = "pre" | "normal" | "slow" | "gap" | "tail";

export const READING_PRE_ROLL_MS = 300;
export const READING_TAIL_MS = 400;

export interface BuildReadingPlanInput {
  speechRate: number;
  doubleRead: boolean;
  isNewWord: boolean;
  readGapMs: number;
}

export function buildReadingPlan(input: BuildReadingPlanInput): ReadingPlan {
  const fast: ReadingStep = { kind: "normal", rate: input.speechRate };
  if (!input.doubleRead) {
    // 单读：不垫预备、不留白，点一下就读
    return { preRollMs: 0, steps: [fast], gapMs: 0, tailMs: 0 };
  }
  const slow: ReadingStep = { kind: "slow", rate: 1 };
  return {
    preRollMs: READING_PRE_ROLL_MS,
    steps: input.isNewWord ? [slow, fast] : [fast, slow],
    gapMs: Math.max(0, input.readGapMs),
    tailMs: READING_TAIL_MS,
  };
}

export interface ReadingRunHooks {
  /** 播放某一步（resolve 表示播完或被取消） */
  play(step: ReadingStep): Promise<void>;
  sleep(ms: number): Promise<void>;
  isCancelled(): boolean;
  onPhase?(phase: ReadingPhase): void;
}

/** 按计划顺序执行；任一步被取消返回 false */
export async function runReadingPlan(
  plan: ReadingPlan,
  hooks: ReadingRunHooks
): Promise<boolean> {
  const cancelled = () => hooks.isCancelled();

  if (plan.preRollMs > 0) {
    hooks.onPhase?.("pre");
    await hooks.sleep(plan.preRollMs);
    if (cancelled()) return false;
  }

  for (let i = 0; i < plan.steps.length; i++) {
    const step = plan.steps[i]!;
    hooks.onPhase?.(step.kind);
    await hooks.play(step);
    if (cancelled()) return false;
    if (i < plan.steps.length - 1 && plan.gapMs > 0) {
      hooks.onPhase?.("gap");
      await hooks.sleep(plan.gapMs);
      if (cancelled()) return false;
    }
  }

  if (plan.tailMs > 0) {
    hooks.onPhase?.("tail");
    await hooks.sleep(plan.tailMs);
    if (cancelled()) return false;
  }

  return true;
}
