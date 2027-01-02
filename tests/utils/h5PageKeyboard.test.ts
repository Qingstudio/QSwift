import { describe, expect, it } from "vitest";
import { shouldIgnorePageShortcut } from "@/utils/h5PageKeyboard";

function fakeTarget(init: Partial<{
  tagName: string;
  isContentEditable: boolean;
  closestButton: boolean;
}> = {}) {
  return {
    tagName: init.tagName ?? "BODY",
    isContentEditable: init.isContentEditable ?? false,
    closest: (selector: string) =>
      selector === "button" && init.closestButton ? {} : null,
  };
}

describe("h5PageKeyboard", () => {
  it("忽略 IME 组合态", () => {
    const e = { isComposing: true, key: "x", target: null } as KeyboardEvent;
    expect(shouldIgnorePageShortcut(e)).toBe(true);
  });

  it("放行 Ctrl/Cmd/Alt 组合键，不吞浏览器快捷键", () => {
    expect(
      shouldIgnorePageShortcut({ key: "s", ctrlKey: true, target: null } as KeyboardEvent)
    ).toBe(true);
    expect(
      shouldIgnorePageShortcut({ key: "z", metaKey: true, target: null } as KeyboardEvent)
    ).toBe(true);
    expect(
      shouldIgnorePageShortcut({ key: "l", altKey: true, target: null } as KeyboardEvent)
    ).toBe(true);
  });

  it("忽略输入框/文本域/下拉框内按键", () => {
    expect(
      shouldIgnorePageShortcut({ key: "s", target: fakeTarget({ tagName: "INPUT" }) } as unknown as KeyboardEvent)
    ).toBe(true);
    expect(
      shouldIgnorePageShortcut({ key: "Enter", target: fakeTarget({ tagName: "TEXTAREA" }) } as unknown as KeyboardEvent)
    ).toBe(true);
    expect(
      shouldIgnorePageShortcut({ key: "1", target: fakeTarget({ tagName: "SELECT" }) } as unknown as KeyboardEvent)
    ).toBe(true);
  });

  it("忽略 contentEditable 区域", () => {
    expect(
      shouldIgnorePageShortcut({ key: "z", target: fakeTarget({ isContentEditable: true }) } as unknown as KeyboardEvent)
    ).toBe(true);
  });

  it("焦点在按钮上时把 Space/Enter 交给原生点击", () => {
    const buttonTarget = fakeTarget({ tagName: "BUTTON", closestButton: true });
    expect(
      shouldIgnorePageShortcut({ code: "Space", key: " ", target: buttonTarget } as unknown as KeyboardEvent)
    ).toBe(true);
    expect(
      shouldIgnorePageShortcut({ key: "Enter", target: buttonTarget } as unknown as KeyboardEvent)
    ).toBe(true);
    // 数字快捷键在按钮焦点下仍由学习页处理
    expect(
      shouldIgnorePageShortcut({ key: "1", target: buttonTarget } as unknown as KeyboardEvent)
    ).toBe(false);
  });

  it("普通页面目标的单键不忽略", () => {
    expect(
      shouldIgnorePageShortcut({ key: "z", target: fakeTarget() } as unknown as KeyboardEvent)
    ).toBe(false);
    expect(
      shouldIgnorePageShortcut({ code: "Space", key: " ", target: fakeTarget() } as unknown as KeyboardEvent)
    ).toBe(false);
  });
});
