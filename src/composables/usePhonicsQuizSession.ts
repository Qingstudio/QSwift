import { computed, ref } from "vue";
import {
  buildQuizQueue,
  handleAnswerSubmit,
  type QuizMode,
  type QuizQuestion,
} from "@/core/phonicsQuiz";
import type { AccentType } from "@/data/phonicsData";
import { PHONEME_GROUPS } from "@/data/phonicsData";

export function usePhonicsQuizSession(getAccent: () => AccentType = () => "us") {
  const mode = ref<QuizMode>("group");
  const groupId = ref(PHONEME_GROUPS[0]?.id ?? "monophthongs");
  const queue = ref<QuizQuestion[]>([]);
  const currentIndex = ref(0);
  const answered = ref(false);
  const lastCorrect = ref(false);
  const selectedId = ref<string | null>(null);
  const completed = ref(false);

  const currentQuestion = computed(() => queue.value[currentIndex.value] ?? null);

  const progressLabel = computed(() => {
    const total = queue.value.length;
    if (total === 0) return "0 / 0";
    return `${Math.min(currentIndex.value + 1, total)} / ${total}`;
  });

  const progressPct = computed(() => {
    const total = queue.value.length;
    if (total === 0) return 0;
    return Math.round(((currentIndex.value + (answered.value ? 1 : 0)) / total) * 100);
  });

  function resetSession(nextMode?: QuizMode, nextGroupId?: string) {
    if (nextMode) mode.value = nextMode;
    if (nextGroupId) groupId.value = nextGroupId;
    queue.value = buildQuizQueue(mode.value, {
      groupId: groupId.value,
      accent: getAccent(),
    });
    currentIndex.value = 0;
    answered.value = false;
    lastCorrect.value = false;
    selectedId.value = null;
    completed.value = queue.value.length === 0;
  }

  function setMode(next: QuizMode) {
    if (mode.value === next) return;
    mode.value = next;
    resetSession();
  }

  function setGroupId(id: string) {
    groupId.value = id;
    if (mode.value === "group") {
      resetSession();
    }
  }

  function submitAnswer(id: string) {
    const q = currentQuestion.value;
    if (!q || answered.value) return;

    selectedId.value = id;
    const result = handleAnswerSubmit({
      queue: queue.value,
      currentIndex: currentIndex.value,
      selectedId: id,
      accent: getAccent(),
    });

    queue.value = result.nextQueue;
    lastCorrect.value = result.isCorrect;
    answered.value = true;
  }

  function goNext(): boolean {
    answered.value = false;
    selectedId.value = null;

    const nextIdx = currentIndex.value + 1;
    if (nextIdx >= queue.value.length) {
      completed.value = true;
      return true;
    }
    currentIndex.value = nextIdx;
    return false;
  }

  return {
    mode,
    groupId,
    queue,
    currentIndex,
    answered,
    lastCorrect,
    selectedId,
    completed,
    currentQuestion,
    progressLabel,
    progressPct,
    resetSession,
    setMode,
    setGroupId,
    submitAnswer,
    goNext,
  };
}