/** 键盘事件目标的最小结构（浏览器 HTMLElement 的鸭子类型子集，便于 node 单测） */
interface KeyboardTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  closest?: (selector: string) => unknown;
}

/** H5 页面级快捷键：忽略输入控件、IME 组合态、浏览器组合键与按钮焦点态 */
export function shouldIgnorePageShortcut(e: KeyboardEvent): boolean {
  if (e.isComposing || e.key === "Process") {
    return true;
  }
  // Ctrl/Cmd/Alt 组合键（Ctrl+S/L/Z、Cmd+R 等）一律放行给浏览器/系统，
  // 避免学习页全局监听吞掉常用快捷键
  if (e.ctrlKey || e.metaKey || e.altKey) {
    return true;
  }
  const t = e.target as KeyboardTargetLike | null;
  if (!t || typeof t !== "object") {
    return false;
  }
  const tag = t.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (t.isContentEditable === true) {
    return true;
  }
  // 焦点停在按钮上时，Space/Enter 交给原生点击，避免全局 preventDefault 抢键
  if (
    (e.code === "Space" || e.key === "Enter") &&
    typeof t.closest === "function" &&
    t.closest("button")
  ) {
    return true;
  }
  return false;
}

export function bindH5Keydown(handler: (e: KeyboardEvent) => void): void {
  if (typeof window === "undefined") {
    return;
  }
  window.addEventListener("keydown", handler);
}

export function unbindH5Keydown(handler: (e: KeyboardEvent) => void): void {
  if (typeof window === "undefined") {
    return;
  }
  window.removeEventListener("keydown", handler);
}
