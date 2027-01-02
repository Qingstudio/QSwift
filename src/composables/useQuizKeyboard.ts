import { onUnmounted, ref, type Ref } from "vue";
import { onHide, onShow, onUnload } from "@dcloudio/uni-app";
import type { WordItem } from "@/core/types";
import { getQuizSession } from "@/state/quizSession";
import type { QuizAnswerPhase } from "@/utils/quizOptionVisual";
import {
  bindH5Keydown,
  shouldIgnorePageShortcut,
  unbindH5Keydown,
} from "@/utils/h5PageKeyboard";

export interface UseQuizKeyboardDeps {
  rhythmSheetOpen: Ref<boolean>;
  currentWord: Ref<WordItem | null>;
  answerPhase: Ref<QuizAnswerPhase>;
  recallBeforeOptions: Ref<boolean>;
  optionsRevealed: Ref<boolean>;
  directOptionPickBlocked: Ref<boolean>;
  ipaMasked: Ref<boolean>;
  showDesktopKeyHint: Ref<boolean>;
  revealRecallOptions: () => void;
  onOptionIndexTap: (index: number) => void;
  replayAudio: () => void;
  onNextWord: () => void;
  canUndo: () => boolean;
  onUndoLastJudgment: () => void;
  onSlipCorrect: () => void;
  onRevealIpa: () => void;
}

/**
 * 背词页 H5 键盘快捷键：1-4 选项、空格重听/下一词、Enter 下一词、Z 撤回、R 掀开选项、I 揭音标。
 * 页面显示时绑定、隐藏/卸载时解绑，弹层打开时屏蔽。
 */
export function useQuizKeyboard(deps: UseQuizKeyboardDeps) {
  const {
    rhythmSheetOpen,
    currentWord,
    answerPhase,
    recallBeforeOptions,
    optionsRevealed,
    directOptionPickBlocked,
    ipaMasked,
    showDesktopKeyHint,
    revealRecallOptions,
    onOptionIndexTap,
    replayAudio,
    onNextWord,
    canUndo,
    onUndoLastJudgment,
    onSlipCorrect,
    onRevealIpa,
  } = deps;

  const quizPageActive = ref(false);

  function onKeyDown(e: KeyboardEvent) {
    if (!quizPageActive.value) {
      return;
    }
    if (rhythmSheetOpen.value) {
      return;
    }
    if (shouldIgnorePageShortcut(e)) {
      return;
    }
    const sess = getQuizSession();
    if (!sess || !currentWord.value) {
      return;
    }

    if (answerPhase.value === "unanswered" && ["1", "2", "3", "4"].includes(e.key)) {
      if (recallBeforeOptions.value && !optionsRevealed.value) {
        revealRecallOptions();
        return;
      }
      if (directOptionPickBlocked.value) {
        return;
      }
      const idx = parseInt(e.key, 10) - 1;
      onOptionIndexTap(idx);
      return;
    }

    if (e.code === "Space") {
      e.preventDefault();
      if (answerPhase.value !== "unanswered") {
        onNextWord();
      } else {
        void replayAudio();
      }
      return;
    }

    if (e.key === "Enter" && answerPhase.value !== "unanswered") {
      e.preventDefault();
      onNextWord();
      return;
    }

    if (e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (canUndo()) {
        onUndoLastJudgment();
      } else if (answerPhase.value === "correct") {
        onSlipCorrect();
      }
      return;
    }

    if (
      answerPhase.value === "unanswered" &&
      (e.key.toLowerCase() === "r" || e.code === "KeyR")
    ) {
      revealRecallOptions();
      return;
    }

    if (
      answerPhase.value === "unanswered" &&
      (e.key.toLowerCase() === "i" || e.code === "KeyI") &&
      ipaMasked.value
    ) {
      onRevealIpa();
    }
  }

  function detectDesktopKeyHints() {
    // #ifdef H5
    if (typeof window !== "undefined") {
      showDesktopKeyHint.value = window.matchMedia("(min-width: 501px)").matches;
    }
    // #endif
  }

  function bindKeyboard() {
    quizPageActive.value = true;
    bindH5Keydown(onKeyDown);
  }

  function unbindKeyboard() {
    quizPageActive.value = false;
    unbindH5Keydown(onKeyDown);
  }

  onShow(() => bindKeyboard());
  onHide(() => unbindKeyboard());
  onUnload(() => unbindKeyboard());
  onUnmounted(() => unbindKeyboard());

  return { detectDesktopKeyHints, bindKeyboard, unbindKeyboard };
}
