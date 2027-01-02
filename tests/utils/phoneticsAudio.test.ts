import { describe, expect, it } from "vitest";
import { PHONETICS_AUDIO } from "@/data/phoneticsAudio";
import { PHONEMES_48 } from "@/data/phonicsData";
import { PHONEME_QUIZ_EXAMPLES } from "@/data/phonemeQuizExamples";
import { PHONEME_TTS_TEXT } from "@/utils/phoneticsUi";
import {
  phoneticsAudioFilename,
  phoneticsAudioKey,
} from "@/utils/phoneticsAudio";

const FILENAME_RE = /^ph_[pw]_[a-z0-9_]+_[a-f0-9]{6}\.mp3$/;

describe("phoneticsAudio manifest", () => {
  it("覆盖全部音标提示音与例词，且美/英文件名齐全", () => {
    const prompts = new Set(Object.values(PHONEME_TTS_TEXT));
    for (const text of prompts) {
      const pair = PHONETICS_AUDIO[phoneticsAudioKey("prompt", text)];
      expect(pair, `prompt ${text}`).toBeTruthy();
      expect(pair.us).toMatch(FILENAME_RE);
      expect(pair.uk).toMatch(FILENAME_RE);
    }

    const words = new Set<string>();
    for (const p of PHONEMES_48) words.add(p.example.word.toLowerCase());
    for (const rows of Object.values(PHONEME_QUIZ_EXAMPLES)) {
      for (const row of rows) words.add(row.word.toLowerCase());
    }
    for (const w of words) {
      const pair = PHONETICS_AUDIO[phoneticsAudioKey("word", w)];
      expect(pair, `word ${w}`).toBeTruthy();
      expect(pair.us).toMatch(FILENAME_RE);
      expect(pair.uk).toMatch(FILENAME_RE);
      expect(pair.us).not.toBe(pair.uk);
    }
  });

  it("按口音解析文件名，未收录词返回 null", () => {
    expect(phoneticsAudioFilename("word", "See", "us")).toBe(
      PHONETICS_AUDIO["w:see"].us
    );
    expect(phoneticsAudioFilename("word", "see", "uk")).toBe(
      PHONETICS_AUDIO["w:see"].uk
    );
    expect(phoneticsAudioFilename("prompt", "ee", "uk")).toBe(
      PHONETICS_AUDIO["p:ee"].uk
    );
    expect(phoneticsAudioFilename("word", "zzzznotaword", "us")).toBeNull();
  });

  it("音标课堂例题双音标已补齐且美英不同", () => {
    const rows = Object.values(PHONEME_QUIZ_EXAMPLES).flat();
    expect(rows.length).toBe(144);
    for (const row of rows) {
      expect(row.uk, row.word).toMatch(/^\/.+\/$/);
      expect(row.us, row.word).toMatch(/^\/.+\/$/);
      expect(row.meaning, row.word).not.toBe("—");
    }
  });
});
