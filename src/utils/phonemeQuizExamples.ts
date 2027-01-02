import type { PhonemeItem } from "@/data/phonicsData";
import {
  PHONEME_QUIZ_EXAMPLES,
  type PhonemeQuizExampleRow,
} from "@/data/phonemeQuizExamples";
import { accentToDataAccent, exampleIpa } from "@/utils/phoneticsUi";
import type { PronunciationAccent } from "@/utils/pronunciation";

export function quizExamplesFor(item: PhonemeItem): PhonemeQuizExampleRow[] {
  const rows = PHONEME_QUIZ_EXAMPLES[item.id];
  if (rows?.length) {
    return rows;
  }
  const e = item.example;
  return [
    {
      word: e.word,
      uk: e.uk,
      us: e.us,
      meaning: e.meaning,
      segments: [e.word, "", ""] as [string, string, string],
    },
  ];
}

export function rowIpa(row: PhonemeQuizExampleRow, accent: PronunciationAccent): string {
  const a = accentToDataAccent(accent);
  return a === "uk" ? row.uk : row.us;
}

export function rowHighlightNodes(row: PhonemeQuizExampleRow): string {
  const [pre = "", mid = "", suf = ""] = row.segments;
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<span>${esc(pre)}<span style="font-weight:900;text-decoration:underline">${esc(mid)}</span>${esc(suf)}</span>`;
}