import type { ReportListSlice } from "@/utils/reportGroupStats";

/** 扫读清单（含局内复盘）：助记默认全量显示，仅右上角「助记」按钮可关闭 */
export function defaultMnemonicOpenForReportSlice(
  _slice: ReportListSlice | undefined
): boolean {
  return true;
}