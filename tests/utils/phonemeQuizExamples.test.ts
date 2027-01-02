import { describe, expect, it } from "vitest";
import { PHONEMES_48 } from "@/data/phonicsData";
import {
  phoneticsAudioFilename,
} from "@/utils/phoneticsAudio";
import {
  contrastExampleFor,
  quizExamplesFor,
  rowIpa,
} from "@/utils/phonemeQuizExamples";

describe("quizExamplesFor（音标课堂三例词）", () => {
  it("48 个音标都有例词，且 i_long 走组键兜底拿到 3 词", () => {
    for (const p of PHONEMES_48) {
      const rows = quizExamplesFor(p);
      expect(rows.length, p.id).toBeGreaterThanOrEqual(1);
      expect(rows.length, p.id).toBeLessThanOrEqual(3);
    }
    const iLong = PHONEMES_48.find((p) => p.id === "i_long")!;
    expect(quizExamplesFor(iLong).map((r) => r.word)).toEqual([
      "see",
      "tree",
      "me",
    ]);
  });

  it("每行例词都能解析到美/英双口音内置音频，且 IPA 非空", () => {
    for (const p of PHONEMES_48) {
      for (const row of quizExamplesFor(p)) {
        for (const accent of ["us", "uk"] as const) {
          expect(
            phoneticsAudioFilename("word", row.word, accent),
            `${p.id}/${row.word}/${accent}`
          ).toBeTruthy();
          expect(rowIpa(row, accent), `${p.id}/${row.word}`).toMatch(
            /^\/.+\/$/
          );
        }
      }
    }
  });

  it("48 个音标都有易混对比词，且对比音标在易混矩阵内、音频齐全", () => {
    for (const p of PHONEMES_48) {
      const c = contrastExampleFor(p);
      expect(c, p.id).toBeTruthy();
      expect(c!.distractor.id, p.id).not.toBe(p.id);
      expect(
        p.distractors.includes(c!.distractor.id),
        `${p.id} distractor ${c!.distractor.id}`
      ).toBe(true);
      expect(c!.row.word.length).toBeGreaterThan(0);
      expect(c!.row.meaning.length).toBeGreaterThan(0);
      for (const accent of ["us", "uk"] as const) {
        expect(
          phoneticsAudioFilename("word", c!.row.word, accent),
          `${p.id}/contrast/${c!.row.word}/${accent}`
        ).toBeTruthy();
        expect(rowIpa(c!.row, accent), `${p.id}/contrast/${c!.row.word}`).toMatch(
          /^\/.+\/$/
        );
      }
    }
  });
});
