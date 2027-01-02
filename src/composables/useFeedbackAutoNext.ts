import { ref, type Ref } from "vue";

export interface FeedbackAutoNextController {
  running: Ref<boolean>;
  /** 答对且开启自动下一词时为 true，用于显示边框进度 */
  progressVisible: Ref<boolean>;
  start: (durationMs: number) => void;
  cancel: () => void;
  dispose: () => void;
}

/**
 * 答对后自动切词的倒计时（与 SVG 边框动画时长一致），可打断。
 */
export function useFeedbackAutoNext(onComplete: () => void): FeedbackAutoNextController {
  const running = ref(false);
  const progressVisible = ref(false);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let token = 0;

  function clearTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function cancel() {
    token += 1;
    clearTimer();
    running.value = false;
    progressVisible.value = false;
  }

  function dispose() {
    cancel();
  }

  function start(durationMs: number) {
    cancel();
    if (durationMs <= 0) {
      return;
    }
    const myToken = token;
    progressVisible.value = true;
    running.value = true;
    timer = setTimeout(() => {
      if (myToken !== token) {
        return;
      }
      clearTimer();
      running.value = false;
      progressVisible.value = false;
      onComplete();
    }, durationMs);
  }

  return { running, progressVisible, start, cancel, dispose };
}