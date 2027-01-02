import type { WordItem } from "@/core/types";
import type { PronunciationAccent } from "@/utils/pronunciation";
import { playWord, playWordReading, stop } from "@/adapters/audio";
import { speechRateFromSettings } from "@/utils/speechRate";
import { initAppStorage } from "@/state/appStorage";

let playGeneration = 0;

/**
 * 切词 / 连按重听：先停上一实例，再按当前朗读节奏（双读 + 留白 + 慢速复听）播放下一条，不阻塞 UI。
 * 返回的 Promise 在整段朗读结束或被下一次点击打断时 resolve。
 */
export function playWordNonBlocking(
  word: WordItem,
  opts?: { onEnded?: () => void; accent?: PronunciationAccent; /** 只读一遍常速 Kokoro，不走双读节奏 */ single?: boolean }
): Promise<void> {
  const gen = ++playGeneration;
  stop();
  if (opts?.single) {
    const accent = opts.accent ?? "us";
    let rate = 1;
    try {
      rate = speechRateFromSettings(initAppStorage().settings);
    } catch {
      /* ignore */
    }
    return playWord(word, { accent, variant: "normal", rate, onEnded: opts?.onEnded })
      .then(() => {
        if (gen === playGeneration) opts?.onEnded?.();
      })
      .catch((e) => {
        if (gen === playGeneration) console.warn("[quiz-audio] play failed", e);
      });
  }
  return playWordReading(word, { accent: opts?.accent })
    .then(() => {
      if (gen === playGeneration) opts?.onEnded?.();
    })
    .catch((e) => {
      if (gen === playGeneration) {
        console.warn("[quiz-audio] play failed", e);
      }
    });
}

export function cancelInFlightWordAudio(): void {
  playGeneration += 1;
  stop();
}

/** 测试用 */
export function __resetNonBlockingAudioForTests(): void {
  playGeneration = 0;
}
