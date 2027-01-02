import type { PhonemeItem, AccentType } from "@/data/phonicsData";
import { ipaFor } from "@/data/phonicsData";
import type { PronunciationAccent } from "@/utils/pronunciation";

export type PhoneticsReadContent = "symbol_only" | "with_examples";

export const PHONETICS_TAP_HINT_KEY = "phonetics_tap_hint_dismissed";
export const PHONETICS_READ_CONTENT_KEY = "phonetics_lead_read_content";

export function accentToDataAccent(accent: PronunciationAccent): AccentType {
  return accent === "uk" ? "uk" : "us";
}

/** TTS 可读的单音/音位提示词（无录音时的音标单音朗读） */
export const PHONEME_TTS_TEXT: Readonly<Record<string, string>> = {
  "/iː/": "ee",
  "/ɪ/": "ih",
  "/e/": "eh",
  "/æ/": "ah",
  "/ɜː/": "er",
  "/ə/": "uh",
  "/ʌ/": "uh",
  "/ɑː/": "ah",
  "/ɑ/": "ah",
  "/uː/": "oo",
  "/ʊ/": "oo",
  "/ɔː/": "aw",
  "/ɒ/": "oh",
  "/eɪ/": "ay",
  "/aɪ/": "eye",
  "/ɔɪ/": "oy",
  "/aʊ/": "ow",
  "/əʊ/": "oh",
  "/ɪə/": "ear",
  "/eə/": "air",
  "/ʊə/": "oor",
  "/p/": "puh",
  "/b/": "buh",
  "/t/": "tuh",
  "/d/": "duh",
  "/k/": "kuh",
  "/ɡ/": "guh",
  "/f/": "fuh",
  "/v/": "vuh",
  "/θ/": "th",
  "/ð/": "th",
  "/s/": "sss",
  "/z/": "zzz",
  "/ʃ/": "sh",
  "/ʒ/": "zh",
  "/h/": "huh",
  "/tʃ/": "ch",
  "/dʒ/": "j",
  "/tr/": "tr",
  "/dr/": "dr",
  "/ts/": "ts",
  "/dz/": "dz",
  "/m/": "mmm",
  "/n/": "nnn",
  "/ŋ/": "ng",
  "/l/": "luh",
  "/r/": "rrr",
  "/j/": "yuh",
  "/w/": "wuh",
};

export function displayIpa(
  item: PhonemeItem,
  accent: PronunciationAccent
): string {
  return ipaFor(item, accentToDataAccent(accent));
}

export function exampleIpa(
  item: PhonemeItem,
  accent: PronunciationAccent
): string {
  const a = accentToDataAccent(accent);
  return a === "uk" ? item.example.uk : item.example.us;
}

export function phonemeTtsText(item: PhonemeItem): string {
  return PHONEME_TTS_TEXT[item.ukIpa] ?? item.example.word;
}

export function phonemeCellId(id: string): string {
  return `ph-cell-${id}`;
}