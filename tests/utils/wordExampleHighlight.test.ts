import { describe, expect, it } from "vitest";
import { formatExampleEnHtml } from "@/utils/wordExampleHighlight";

describe("formatExampleEnHtml", () => {
  it("高亮目标词并转义其余 HTML", () => {
    const html = formatExampleEnHtml("cover", "The cover will cover the cost.");
    expect(html).toContain('<span class="ex-word-hl">cover</span>');
    expect(html.match(/ex-word-hl/g)?.length).toBe(2);
  });

  it("大小写不敏感", () => {
    const html = formatExampleEnHtml("Cover", "cover the book");
    expect(html).toContain('<span class="ex-word-hl">cover</span>');
  });

  it("空句或空词目仅做转义", () => {
    expect(formatExampleEnHtml("", "Hello")).toBe("Hello");
    expect(formatExampleEnHtml("hi", "")).toBe("");
  });
});