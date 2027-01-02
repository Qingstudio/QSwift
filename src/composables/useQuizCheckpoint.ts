import { ref, type Ref } from "vue";
import type { WordItem } from "@/core/types";
import { loadDeck } from "@/adapters/deck/loadDeck";
import { getStorageIO, initAppStorage } from "@/state/appStorage";
import { getActiveGroup } from "@/state/activeGroup";
import type { QuizOptionItem } from "@/components/quiz/OptionListView.vue";
import type { QuizAnswerPhase } from "@/utils/quizOptionVisual";
import { elapsedAnswerMs, type QuizAnswerClock } from "@/utils/quizAnswerClock";
import { splitPosAndMeaning } from "@/utils/wordDisplay";
import {
  readValidCheckpoint,
  writeGroupCheckpoint,
} from "@/utils/groupCheckpointSync";

export interface UseQuizCheckpointDeps {
  answerPhase: Ref<QuizAnswerPhase>;
  selectedIndex: Ref<number | null>;
  hintUsed: Ref<boolean>;
  optionsRevealed: Ref<boolean>;
  wordFaceRevealed: Ref<boolean>;
  blindHintStep: Ref<number>;
  stageFeedbackLine: Ref<string>;
  judgmentSeq: Ref<number>;
  options: Ref<QuizOptionItem[]>;
  answerClock: Ref<QuizAnswerClock>;
  recallBeforeOptions: Ref<boolean>;
  blindListen: Ref<boolean>;
  currentWord: Ref<WordItem | null>;
}

function optionsFromCheckpoint(
  stored: { text: string; isCorrect: boolean }[]
): QuizOptionItem[] {
  return stored.map((o) => {
    const { pos, meaning } = splitPosAndMeaning(o.text);
    return { text: o.text, pos, meaning, isCorrect: o.isCorrect };
  });
}

/**
 * 背词页检查点：离开/切题时落盘当前作答态，回来时恢复 UI 状态。
 */
export function useQuizCheckpoint(deps: UseQuizCheckpointDeps) {
  const {
    answerPhase,
    selectedIndex,
    hintUsed,
    optionsRevealed,
    wordFaceRevealed,
    blindHintStep,
    stageFeedbackLine,
    judgmentSeq,
    options,
    answerClock,
    recallBeforeOptions,
    blindListen,
    currentWord,
  } = deps;

  const packWordsForCheckpoint = ref<WordItem[]>([]);

  function syncQuizCheckpoint(phase: "quiz" | "quiz-feedback") {
    const root = initAppStorage();
    const words = packWordsForCheckpoint.value;
    if (!words.length || !getActiveGroup()) {
      return;
    }
    const now = Date.now();
    writeGroupCheckpoint({
      io: getStorageIO(),
      root,
      words,
      phase,
      quizUi: {
        answerPhase: answerPhase.value,
        selectedIndex: selectedIndex.value,
        hintUsed: hintUsed.value,
        optionsRevealed: optionsRevealed.value,
        wordFaceRevealed: wordFaceRevealed.value,
        blindHintStep: blindHintStep.value,
        stageFeedbackLine: stageFeedbackLine.value,
        judgmentSeq: judgmentSeq.value,
        lastJudgedWordId:
          answerPhase.value !== "unanswered"
            ? currentWord.value?.id
            : undefined,
        pausedElapsedMs: elapsedAnswerMs(answerClock.value, now, {
          recallBeforeOptions: recallBeforeOptions.value,
          blindListen: blindListen.value,
        }),
        options:
          answerPhase.value !== "unanswered"
            ? options.value.map((o) => ({ text: o.text, isCorrect: o.isCorrect }))
            : undefined,
      },
      anchorStudySessionId: getActiveGroup()?.practiceScope?.parentStudySessionId,
    });
  }

  async function bootstrapQuizCheckpointUi() {
    const io = getStorageIO();
    const root = initAppStorage();
    const group = getActiveGroup();
    if (!group) {
      return;
    }
    const pack = await loadDeck(group.deckId);
    packWordsForCheckpoint.value = pack.words;
    const cp = readValidCheckpoint({ io, root, words: pack.words });
    if (!cp?.quizUi || cp.phase === "list") {
      return;
    }
    answerPhase.value = cp.quizUi.answerPhase;
    selectedIndex.value = cp.quizUi.selectedIndex;
    hintUsed.value = cp.quizUi.hintUsed;
    optionsRevealed.value = cp.quizUi.optionsRevealed;
    wordFaceRevealed.value = cp.quizUi.wordFaceRevealed;
    blindHintStep.value = cp.quizUi.blindHintStep;
    stageFeedbackLine.value = cp.quizUi.stageFeedbackLine;
    judgmentSeq.value = cp.quizUi.judgmentSeq;
    /** 反馈态恢复：按快照原序重建选项，selectedIndex 才能对准用户当时误选的项 */
    if (cp.quizUi.options?.length && cp.quizUi.answerPhase !== "unanswered") {
      options.value = optionsFromCheckpoint(cp.quizUi.options);
    }
  }

  return {
    packWordsForCheckpoint,
    syncQuizCheckpoint,
    bootstrapQuizCheckpointUi,
  };
}
