import type { PhonemeItem, AccentType } from "@/data/phonicsData";
import { ipaFor } from "@/data/phonicsData";
import type { PronunciationAccent } from "@/utils/pronunciation";

export type PhoneticsReadContent = "symbol_only" | "with_examples";

export const PHONETICS_TAP_HINT_KEY = "phonetics_tap_hint_dismissed";
export const PHONETICS_READ_CONTENT_KEY = "phonetics_lead_read_content";

export function accentToDataAccent(accent: PronunciationAccent): AccentType {
  return accent === "uk" ? "uk" : "us";
}

/** TTS 可读的单音/音位提示词（无录音时的音标单音朗读）
 *  提示词仅作为音频清单 key 使用；实际发音由 synth_phonetics.py 的
 *  PROMPT_IPA 表控制（绕过 phonemizer 直接喂 IPA 给 Kokoro），
 *  因为 espeak 会把 ih/eh/ay/ow/oor/th/sh/ch/zh/ng 等误读成字母名。 */
export const PHONEME_TTS_TEXT: Readonly<Record<string, string>> = {
  "/iː/": "ee",
  "/ɪ/": "ih",
  "/e/": "eh",
  "/æ/": "ae",
  "/ɜː/": "er",
  "/ə/": "schwa",
  "/ʌ/": "uh",
  "/ɑː/": "ah",
  "/ɑ/": "ah",
  "/uː/": "oo",
  "/ʊ/": "oo_short",
  "/ɔː/": "aw",
  "/ɒ/": "o_short",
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
  "/ð/": "dh",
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