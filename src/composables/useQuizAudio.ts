import type { Ref } from "vue";
import type { WordItem } from "@/core/types";
import type { QuizAnswerPhase } from "@/utils/quizOptionVisual";
import type { PhoneticSystem } from "@/utils/pronunciation";
import {
  startQuizClock,
  type QuizAnswerClock,
} from "@/utils/quizAnswerClock";
import { playWordNonBlocking } from "@/composables/useNonBlockingWordAudio";
import { playWordSlow, stop } from "@/adapters/audio";

export interface UseQuizAudioDeps {
  currentWord: Ref<WordItem | null>;
  answerPhase: Ref<QuizAnswerPhase>;
  blindListen: Ref<boolean>;
  answerClock: Ref<QuizAnswerClock>;
  effectiveAccent: Ref<PhoneticSystem>;
  autoNextRunning: Ref<boolean>;
  cancelAutoNext: () => void;
}

/**
 * 背词页音频：进题/重听、慢读、反馈补读。
 * 盲听模式首次播放时才起钟——听音频的时间不计入反应时。
 */
export function useQuizAudio(deps: UseQuizAudioDeps) {
  const {
    currentWord,
    answerPhase,
    blindListen,
    answerClock,
    effectiveAccent,
    autoNextRunning,
    cancelAutoNext,
  } = deps;

  function replayAudio(opts?: { single?: boolean }) {
    const word = currentWord.value;
    if (!word) {
      return;
    }
    if (
      blindListen.value &&
      answerPhase.value === "unanswered" &&
      !answerClock.value.started
    ) {
      startQuizClock(answerClock.value, Date.now());
    }
    playWordNonBlocking(word, {
      accent: effectiveAccent.value,
      single: opts?.single,
    });
  }

  function onReplayTap() {
    if (answerPhase.value === "correct" && autoNextRunning.value) {
      cancelAutoNext();
    }
    void replayAudio();
  }

  /** 慢读：只播一遍原生慢速（缺失时 0.78× 兜底），不重走整套节奏 */
  function onSlowRead() {
    const word = currentWord.value;
    if (!word) return;
    stop();
    void playWordSlow(word, { accent: effectiveAccent.value }).catch((e) => {
      console.warn("[quiz-audio] slow play failed", e);
    });
  }

  function onWordFaceTap() {
    if (answerPhase.value === "correct" && autoNextRunning.value) {
      cancelAutoNext();
    }
    void replayAudio();
  }

  return { replayAudio, onReplayTap, onSlowRead, onWordFaceTap };
}
