import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scheduleGroup } from "@/core/scheduler";
import { progressEntry } from "./helpers";
import type { WordItem } from "@/core/types";

function loadCet6FullWords(): WordItem[] {
  const raw = readFileSync(
    join(process.cwd(), "static/data/pack_cet6_full.json"),
    "utf-8"
  );
  const pack = JSON.parse(raw) as { words: WordItem[] };
  return pack.words;
}

function median(samples: number[]): number {
  const s = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function benchSchedule(
  words: WordItem[],
  progress: ReturnType<typeof progressEntry>[],
  iterations: number
): number {
  const warmed = scheduleGroup({
    words,
    progress,
    mode: "all",
    groupSize: 20,
    now: Date.now(),
  });
  void warmed;
  const samples: number[] = [];
  const now = Date.now();
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    scheduleGroup({
      words,
      progress,
      mode: "all",
      groupSize: 20,
      now: now + i,
    });
    samples.push(performance.now() - t0);
  }
  return median(samples);
}

describe("scheduler performance baseline", () => {
  it("大词库调度输出与索引优化前一致（回归 + 记录中位耗时）", () => {
    const words = loadCet6FullWords();
    expect(words.length).toBeGreaterThan(6000);

    const modes = ["all", "pool1", "pool2", "pool3"] as const;
    const zero = scheduleGroup({
      words,
      progress: [],
      mode: "all",
      groupSize: 20,
      now: 1e9,
    });
    expect(zero.wordIds).toHaveLength(20);

    const fullMaster = words.map((w) =>
      progressEntry(w.id, {
        pool: 1,
        validHits: 2,
        lastValidHitAt: 1e9 - w.id.length,
      })
    );
    const mastered = scheduleGroup({
      words,
      progress: fullMaster,
      mode: "all",
      groupSize: 20,
      now: 1e9,
    });
    expect(mastered.wordIds).toHaveLength(20);

    for (const mode of modes) {
      const a = scheduleGroup({
        words,
        progress: fullMaster,
        mode,
        groupSize: 20,
        now: 1e9,
      });
      const b = scheduleGroup({
        words,
        progress: fullMaster,
        mode,
        groupSize: 20,
        now: 1e9,
      });
      expect(a.wordIds).toEqual(b.wordIds);
      expect(a.readyCounts).toEqual(b.readyCounts);
      expect(a.warning).toBe(b.warning);
    }

    const ms6656 = benchSchedule(words, fullMaster, 8);
    const partial = words
      .slice(0, 1000)
      .map((w, i) =>
        progressEntry(w.id, {
          pool: i % 3 === 0 ? 1 : 2,
          validHits: i % 3 === 0 ? 2 : 1,
          lastValidHitAt: 1e9 - i * 1000,
        })
      );
    const ms1000 = benchSchedule(words, partial, 8);

    // 记录环境基线，不做硬性毫秒门槛
    console.info(
      `[P1-11 benchmark] words=${words.length} medianMs fullMastered=${ms6656.toFixed(2)} partial1000=${ms1000.toFixed(2)}`
    );
    expect(ms6656).toBeLessThan(5000);
  });
});