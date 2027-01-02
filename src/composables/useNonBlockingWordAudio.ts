import type { WordItem } from "@/core/types";
import type { PronunciationAccent } from "@/utils/pronunciation";
import { playWord, stop } from "@/adapters/audio";

let playGeneration = 0;

/** 切词 / 连按重听：先停上一实例，异步播放下一条，不阻塞 UI */
export function playWordNonBlocking(
  word: WordItem,
  opts?: { onEnded?: () => void; accent?: PronunciationAccent }
): void {
  const gen = ++playGeneration;
  stop();
  void playWord(word, opts).catch((e) => {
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