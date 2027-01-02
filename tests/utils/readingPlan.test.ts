import { describe, expect, it, vi } from "vitest";
import {
  READING_PRE_ROLL_MS,
  READING_TAIL_MS,
  buildReadingPlan,
  runReadingPlan,
  type ReadingPlan,
  type ReadingStep,
} from "../../src/utils/readingPlan";

describe("buildReadingPlan · 单读/双读节奏", () => {
  it("单读：立即朗读一遍，不垫预备、不留白", () => {
    const plan = buildReadingPlan({
      speechRate: 0.85,
      doubleRead: false,
      isNewWord: false,
      readGapMs: 900,
    });
    expect(plan.preRollMs).toBe(0);
    expect(plan.gapMs).toBe(0);
    expect(plan.tailMs).toBe(0);
    expect(plan.steps).toEqual([{ kind: "normal", rate: 0.85 }]);
  });

  it("双读 · 已学过的词：预备 0.3s → 常速 → 留白 → 慢速 → 0.4s 尾留白", () => {
    const plan = buildReadingPlan({
      speechRate: 0.85,
      doubleRead: true,
      isNewWord: false,
      readGapMs: 900,
    });
    expect(plan.preRollMs).toBe(READING_PRE_ROLL_MS);
    expect(plan.gapMs).toBe(900);
    expect(plan.tailMs).toBe(READING_TAIL_MS);
    expect(plan.steps).toEqual([
      { kind: "normal", rate: 0.85 },
      { kind: "slow", rate: 1 },
    ]);
  });

  it("双读 · 新词：先慢后常，先听清再听自然语速", () => {
    const plan = buildReadingPlan({
      speechRate: 0.85,
      doubleRead: true,
      isNewWord: true,
      readGapMs: 1200,
    });
    expect(plan.steps.map((s) => s.kind)).toEqual(["slow", "normal"]);
    expect(plan.steps[1].rate).toBe(0.85);
    expect(plan.gapMs).toBe(1200);
  });
});

describe("runReadingPlan · 顺序与取消", () => {
  const learnedPlan = buildReadingPlan({
    speechRate: 0.85,
    doubleRead: true,
    isNewWord: false,
    readGapMs: 900,
  });

  function makeHooks(plan: ReadingPlan, cancelAtPlay = -1) {
    const events: string[] = [];
    let plays = 0;
    const hooks = {
      events,
      play: vi.fn(async (step: ReadingStep) => {
        plays += 1;
        events.push(`play:${step.kind}@${step.rate}`);
        if (cancelAtPlay === plays) cancelled = true;
      }),
      sleep: vi.fn(async (ms: number) => {
        events.push(`sleep:${ms}`);
      }),
      isCancelled: () => cancelled,
      onPhase: vi.fn((p: string) => events.push(`phase:${p}`)),
    };
    let cancelled = false;
    void plan;
    return hooks;
  }

  it("双读顺序：预备 → 常速 → 留白 → 慢速 → 尾留白", async () => {
    const hooks = makeHooks(learnedPlan);
    const done = await runReadingPlan(learnedPlan, hooks);
    expect(done).toBe(true);
    expect(hooks.events).toEqual([
      "phase:pre",
      "sleep:300",
      "phase:normal",
      "play:normal@0.85",
      "phase:gap",
      "sleep:900",
      "phase:slow",
      "play:slow@1",
      "phase:tail",
      "sleep:400",
    ]);
  });

  it("单读只播一遍、不 sleep", async () => {
    const plan = buildReadingPlan({
      speechRate: 1.0,
      doubleRead: false,
      isNewWord: true,
      readGapMs: 900,
    });
    const hooks = makeHooks(plan);
    expect(await runReadingPlan(plan, hooks)).toBe(true);
    expect(hooks.sleep).not.toHaveBeenCalled();
    expect(hooks.events).toEqual(["phase:normal", "play:normal@1"]);
  });

  it("播放途中被取消：不再进入留白与慢速复听", async () => {
    const hooks = makeHooks(learnedPlan, 1);
    const done = await runReadingPlan(learnedPlan, hooks);
    expect(done).toBe(false);
    expect(hooks.play).toHaveBeenCalledTimes(1);
    expect(hooks.events).not.toContain("sleep:900");
  });

  it("预备拍期间被取消：一次都不播", async () => {
    let cancelled = false;
    const sleep = vi.fn(async () => {
      cancelled = true;
    });
    const plan = buildReadingPlan({
      speechRate: 0.85,
      doubleRead: true,
      isNewWord: false,
      readGapMs: 900,
    });
    const done = await runReadingPlan(plan, {
      play: vi.fn(async () => {}),
      sleep,
      isCancelled: () => cancelled,
    });
    expect(done).toBe(false);
    expect(sleep).toHaveBeenCalledTimes(1);
  });
});
