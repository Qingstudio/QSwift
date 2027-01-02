import { describe, expect, it, vi } from "vitest";
import { useFeedbackAutoNext } from "@/composables/useFeedbackAutoNext";

describe("useFeedbackAutoNext", () => {
  it("fires onComplete after duration", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const ctrl = useFeedbackAutoNext(onComplete);
    ctrl.start(1000);
    expect(ctrl.running.value).toBe(true);
    vi.advanceTimersByTime(999);
    expect(onComplete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(ctrl.running.value).toBe(false);
    ctrl.dispose();
    vi.useRealTimers();
  });

  it("cancel prevents completion", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const ctrl = useFeedbackAutoNext(onComplete);
    ctrl.start(500);
    ctrl.cancel();
    vi.advanceTimersByTime(600);
    expect(onComplete).not.toHaveBeenCalled();
    ctrl.dispose();
    vi.useRealTimers();
  });
});