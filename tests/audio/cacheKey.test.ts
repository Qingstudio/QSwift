import { describe, expect, it } from "vitest";
import { accentCacheKey } from "../../src/adapters/audio/cache";

describe("accentCacheKey", () => {
  it("缓存 Key 带口音前缀，避免美音/英音互相覆盖", () => {
    expect(accentCacheKey("c100_0001_a9f3c2.mp3", "us")).toBe(
      "us__c100_0001_a9f3c2.mp3"
    );
    expect(accentCacheKey("c100_0001_a9f3c2.mp3", "uk")).toBe(
      "uk__c100_0001_a9f3c2.mp3"
    );
    expect(accentCacheKey("c100_0001_a9f3c2.mp3")).toBe(
      "us__c100_0001_a9f3c2.mp3"
    );
  });
});
