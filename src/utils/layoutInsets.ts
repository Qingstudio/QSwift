import { ref } from "vue";

/** App 自定义导航栏顶内边距（px），H5 桌面壳为 0 */
export const statusBarPaddingPx = ref(0);

let applied = false;

export function applyStatusBarPadding(): void {
  if (applied) return;
  applied = true;
  try {
    const info = uni.getSystemInfoSync();
    const h = info.statusBarHeight ?? 0;
    statusBarPaddingPx.value = typeof h === "number" && h > 0 ? h : 0;
  } catch {
    statusBarPaddingPx.value = 0;
  }
}