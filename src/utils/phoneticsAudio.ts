import { PHONETICS_AUDIO } from "@/data/phoneticsAudio";
import type { PronunciationAccent } from "@/utils/pronunciation";

export type PhoneticsAudioKind = "prompt" | "word";

/** 清单键：p:<提示音文本> / w:<例词>（与 synth_phonetics.py 生成规则一致） */
export function phoneticsAudioKey(kind: PhoneticsAudioKind, text: string): string {
  const normalized = text.trim().toLowerCase();
  return `${kind === "prompt" ? "p" : "w"}:${normalized}`;
}

export function phoneticsAudioFilename(
  kind: PhoneticsAudioKind,
  text: string,
  accent: PronunciationAccent
): string | null {
  const pair = PHONETICS_AUDIO[phoneticsAudioKey(kind, text)];
  if (!pair) return null;
  return accent === "uk" ? pair.uk : pair.us;
}
