export function formatStudyDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  if (totalSec < 60) {
    return `${totalSec} 秒`;
  }
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return sec > 0 ? `${min} 分 ${sec} 秒` : `${min} 分`;
}

export function formatFirstCorrectRate(correct: number, total: number): string {
  if (total <= 0) return "—";
  const pct = Math.round((correct / total) * 100);
  return `${pct}%`;
}