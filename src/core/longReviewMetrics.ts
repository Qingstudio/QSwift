import type { StorageIO } from "./storage";
import { LONG_REVIEW_DAY_MS } from "./longReview";

export const LONG_REVIEW_METRICS_KEY = "vocab_long_review_metrics";

export type LongReviewMetricKind = "due_pass" | "due_fail";

export interface LongReviewMetricEvent {
  at: number;
  wordId: string;
  kind: LongReviewMetricKind;
  stage: number;
  elapsedMs?: number;
}

export interface LongReviewMetricsRollup {
  /** 到期首答无提示通过次数 */
  duePassCount: number;
  /** 到期首答失败次数 */
  dueFailCount: number;
  /** 观察窗口内事件数（用于分母提示） */
  eventCount: number;
  /** 样本不足时为 false，界面不展示推断 */
  enoughSamples: boolean;
}

const MIN_SAMPLES_FOR_DISPLAY = 5;

function parseEvents(raw: string | null): LongReviewMetricEvent[] {
  if (!raw) {
    return [];
  }
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) {
      return [];
    }
    return data.filter(isEvent);
  } catch {
    return [];
  }
}

function isEvent(v: unknown): v is LongReviewMetricEvent {
  if (!v || typeof v !== "object") {
    return false;
  }
  const e = v as LongReviewMetricEvent;
  return (
    typeof e.at === "number" &&
    typeof e.wordId === "string" &&
    (e.kind === "due_pass" || e.kind === "due_fail") &&
    typeof e.stage === "number"
  );
}

export function loadLongReviewMetrics(io: StorageIO): LongReviewMetricEvent[] {
  return parseEvents(io.get(LONG_REVIEW_METRICS_KEY));
}

export function appendLongReviewMetric(
  io: StorageIO,
  event: LongReviewMetricEvent
): void {
  const list = loadLongReviewMetrics(io);
  list.push(event);
  const trimmed = list.slice(-500);
  io.set(LONG_REVIEW_METRICS_KEY, JSON.stringify(trimmed));
}

export function rollupLongReviewMetrics(
  events: LongReviewMetricEvent[],
  windowMs = 30 * LONG_REVIEW_DAY_MS
): LongReviewMetricsRollup {
  const cutoff = Date.now() - windowMs;
  const recent = events.filter((e) => e.at >= cutoff);
  let duePassCount = 0;
  let dueFailCount = 0;
  for (const e of recent) {
    if (e.kind === "due_pass") {
      duePassCount += 1;
    } else {
      dueFailCount += 1;
    }
  }
  const eventCount = recent.length;
  return {
    duePassCount,
    dueFailCount,
    eventCount,
    enoughSamples: eventCount >= MIN_SAMPLES_FOR_DISPLAY,
  };
}
