import type { PhonemeItem } from "@/data/phonicsData";
import { PHONEMES_48 } from "@/data/phonicsData";
import {
  PHONEME_QUIZ_EXAMPLES,
  type PhonemeQuizExampleRow,
} from "@/data/phonemeQuizExamples";
import {
  PHONEME_MINIMAL_PAIRS,
  type PhonemeMinimalPair,
} from "@/data/phonemeMinimalPairs";
import { accentToDataAccent, exampleIpa } from "@/utils/phoneticsUi";
import type { PronunciationAccent } from "@/utils/pronunciation";

export function quizExamplesFor(item: PhonemeItem): PhonemeQuizExampleRow[] {
  // 数据遗留：i_long 的 3 行例词挂在组键 "monophthongs" 下
  // （build_phonetics_examples.py 生成的历史结构），其余音标都在自己的 id 键下。
  const rows =
    PHONEME_QUIZ_EXAMPLES[item.id] ??
    (item.id === "i_long" ? PHONEME_QUIZ_EXAMPLES.monophthongs : undefined);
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

export interface ContrastExample {
  /** 对比词（包含易混音） */
  row: PhonemeQuizExampleRow;
  /** 被对比的易混音标 */
  distractor: PhonemeItem;
}

const phonemeById = new Map(PHONEMES_48.map((p) => [p.id, p]));

/** 音标课堂第三槽位的易混对比词（精选最小对立对，见 phonemeMinimalPairs.ts） */
export function contrastExampleFor(item: PhonemeItem): ContrastExample | null {
  const pair: PhonemeMinimalPair | undefined = PHONEME_MINIMAL_PAIRS[item.id];
  if (!pair) return null;
  const distractor = phonemeById.get(pair.distractorId);
  if (!distractor) return null;
  return {
    row: {
      word: pair.word,
      uk: pair.uk,
      us: pair.us,
      meaning: pair.meaning,
      segments: [pair.targetWord, "", ""],
    },
    distractor,
  };
}

export function rowHighlightNodes(row: PhonemeQuizExampleRow): string {
  const [pre = "", mid = "", suf = ""] = row.segments;
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<span>${esc(pre)}<span style="font-weight:900;text-decoration:underline">${esc(mid)}</span>${esc(suf)}</span>`;
}