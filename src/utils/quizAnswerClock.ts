/** 单题作答计时（可注入 now，便于单测/伪时钟） */
export interface QuizAnswerClock {
  /** 切题时递增，作废迟到回调 */
  beatToken: number;
  started: boolean;
  startMs: number;
  recallRevealMs: number | null;
  /** 盲听模式：用户掀开英文拼写的时间点，从此起算作答反应 */
  blindRevealMs: number | null;
  pausedMs: number;
  pauseAnchorMs: number | null;
}

export function createQuizAnswerClock(beatToken: number): QuizAnswerClock {
  return {
    beatToken,
    started: false,
    startMs: 0,
    recallRevealMs: null,
    blindRevealMs: null,
    pausedMs: 0,
    pauseAnchorMs: null,
  };
}

export function startQuizClock(clock: QuizAnswerClock, now: number): void {
  if (clock.started) {
    return;
  }
  clock.started = true;
  clock.startMs = now;
}

export function markRecallOptionsRevealed(clock: QuizAnswerClock, now: number): void {
  if (clock.recallRevealMs == null) {
    clock.recallRevealMs = now;
  }
}

/** 盲听模式：用户掀开英文拼写的时间点；从此起算作答反应 */
export function markBlindSpellingRevealed(
  clock: QuizAnswerClock,
  now: number
): void {
  if (clock.blindRevealMs == null) {
    clock.blindRevealMs = now;
  }
}

export function pauseQuizClock(clock: QuizAnswerClock, now: number): void {
  if (clock.pauseAnchorMs != null || !clock.started) {
    return;
  }
  clock.pauseAnchorMs = now;
}

export function resumeQuizClock(clock: QuizAnswerClock, now: number): void {
  if (clock.pauseAnchorMs == null) {
    return;
  }
  clock.pausedMs += Math.max(0, now - clock.pauseAnchorMs);
  clock.pauseAnchorMs = null;
}

function totalPausedMs(clock: QuizAnswerClock, now: number): number {
  let p = clock.pausedMs;
  if (clock.pauseAnchorMs != null) {
    p += Math.max(0, now - clock.pauseAnchorMs);
  }
  return p;
}

/**
 * 回忆遮罩开时：仅统计揭开选项后的择时，避免长时间思考后秒点误判快答。
 * 盲听模式：仅统计掀开拼写后的择时，听音频/想词时间不计入反应速度。
 * 否则为从起钟到作答的总有效时间（扣除暂停）。
 */
export function elapsedAnswerMs(
  clock: QuizAnswerClock,
  now: number,
  opts?: { recallBeforeOptions?: boolean; blindListen?: boolean }
): number {
  if (!clock.started) {
    return 0;
  }
  const paused = totalPausedMs(clock, now);
  if (opts?.recallBeforeOptions && clock.recallRevealMs != null) {
    return Math.max(0, now - clock.recallRevealMs - paused);
  }
  if (opts?.blindListen && clock.blindRevealMs != null) {
    return Math.max(0, now - clock.blindRevealMs - paused);
  }
  return Math.max(0, now - clock.startMs - paused);
}