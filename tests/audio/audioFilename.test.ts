import { describe, expect, it } from "vitest";
import {
  buildAudioFilename,
  filenameFromAudioUrl,
  parseAudioFilename,
} from "../../src/adapters/audio/audioFilename";

describe("audioFilename", () => {
  it("builds and parses {wordId}_{hash6}.mp3", () => {
    const name = buildAudioFilename("c100_0001", "A9F3C2");
    expect(name).toBe("c100_0001_a9f3c2.mp3");
    expect(parseAudioFilename(name)).toEqual({
      wordId: "c100_0001",
      hash6: "a9f3c2",
    });
  });

  it("rejects invalid hash6", () => {
    expect(() => buildAudioFilename("c100_0001", "xyz")).toThrow();
  });

  it("parses from CDN URL path", () => {
    expect(
      filenameFromAudioUrl("https://cdn.example.com/audio/c100_0042_deadbe.mp3?x=1")
    ).toBe("c100_0042_deadbe.mp3");
  });
});