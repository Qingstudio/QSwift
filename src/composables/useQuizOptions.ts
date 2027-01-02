import { computed, ref, type Ref } from "vue";
import type { WordItem } from "@/core/types";
import type { QuizOptionItem } from "@/components/quiz/OptionListView.vue";
import { loadDeck } from "@/adapters/deck/loadDeck";
import { getQuizSession } from "@/state/quizSession";
import { resolveOptionVisual, type QuizAnswerPhase } from "@/utils/quizOptionVisual";
import {
  buildMeaningToWordIndex,
  lookupDistractorWord,
  optionStateCaption,
  resolveOptionDisplayState,
  type OptionDisplayState,
} from "@/utils/quizOptionLayout";
import { buildPosDistractorIndex, pickDistractors } from "@/utils/distractorPool";
import { splitPosAndMeaning } from "@/utils/wordDisplay";

export interface UseQuizOptionsDeps {
  options: Ref<QuizOptionItem[]>;
  answerPhase: Ref<QuizAnswerPhase>;
  selectedIndex: Ref<number | null>;
  fastHighlight: Ref<boolean>;
}

/**
 * 背词页选项：干扰项索引加载、每题洗牌，以及选项的展示态/注释/干扰词。
 */
export function useQuizOptions(deps: UseQuizOptionsDeps) {
  const { options, answerPhase, selectedIndex, fastHighlight } = deps;

  const distractorIndex = ref<Map<string, string>>(new Map());
  /** 词性 -> 同词性释义池：运行时动态替换干扰项用 */
  const posDistractorIndex = ref<Map<string, string[]>>(new Map());

  async function loadDistractorIndex() {
    const sess = getQuizSession();
    if (!sess) return;
    try {
      const pack = await loadDeck(sess.deckId);
      distractorIndex.value = buildMeaningToWordIndex(pack.words);
      posDistractorIndex.value = buildPosDistractorIndex(pack.words);
    } catch {
      distractorIndex.value = new Map();
      posDistractorIndex.value = new Map();
    }
  }

  function shuffleOptions(word: WordItem): QuizOptionItem[] {
    const toOption = (raw: string, isCorrect: boolean): QuizOptionItem => {
      const { pos, meaning } = splitPosAndMeaning(raw);
      return { text: raw, pos, meaning, isCorrect };
    };
    const distractors = pickDistractors({
      word,
      posIndex: posDistractorIndex.value,
    });
    const list: QuizOptionItem[] = [
      toOption(word.meaning, true),
      ...distractors.map((d) => toOption(d, false)),
    ];
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function optionRole(index: number) {
    if (fastHighlight.value) {
      return options.value[index]?.isCorrect ? ("picked-correct" as const) : ("muted" as const);
    }
    return resolveOptionVisual(index, answerPhase.value, selectedIndex.value, options.value);
  }

  const optionStates = computed<OptionDisplayState[]>(() =>
    options.value.map((_, i) => resolveOptionDisplayState(optionRole(i)))
  );

  const optionCaptions = computed(() =>
    optionStates.value.map((s) => optionStateCaption(s))
  );

  const distractorWords = computed<string[]>(() =>
    options.value.map((opt) =>
      opt.isCorrect ? "" : lookupDistractorWord(opt.text, distractorIndex.value)
    )
  );

  return {
    loadDistractorIndex,
    shuffleOptions,
    optionStates,
    optionCaptions,
    distractorWords,
  };
}
