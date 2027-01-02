import type { WordItem } from "@/core/types";
import type { PronunciationAccent } from "@/utils/pronunciation";
import {
  buildAudioFilename,
  filenameFromAudioUrl,
  parseAudioFilename,
} from "./audioFilename";
import { challengeLemmaBuiltinFile } from "@/data/challengeLemmaAudio";
import { hasBundledKokoroRelease, isKokoroOnlyDeck } from "./audioManifest";

export type WordAudioMeta = WordItem & {
  /** 旧版美音回写字段（兼容） */
  audioFile?: string;
  audioHash?: string;
};

function resolveFromFields(
  wordId: string,
  file?: string,
  hash?: string,
  url?: string
): string | null {
  if (file) {
    return parseAudioFilename(file) ? file : null;
  }
  if (hash) {
    try {
      return buildAudioFilename(wordId, hash);
    } catch {
      return null;
    }
  }
  if (url) {
    return filenameFromAudioUrl(url);
  }
  return null;
}

/** 按口音解析标准 mp3 文件名（不含目录），美/英字段严格隔离 */
export function resolveCanonicalFilename(
  word: WordItem,
  accent: PronunciationAccent = "us"
): string | null {
  const w = word as WordAudioMeta;
  if (accent === "uk") {
    return resolveFromFields(
      word.id,
      w.audioFileUk,
      w.audioHashUk,
      w.audioUrlUk
    );
  }
  return resolveFromFields(
    word.id,
    w.audioFileUs || w.audioFile,
    w.audioHashUs || w.audioHash,
    w.audioUrlUs || word.audioUrl
  );
}

/** 按口音解析 CDN 远程地址，美/英字段严格隔离 */
export function resolveCdnUrl(
  word: WordItem,
  accent: PronunciationAccent = "us"
): string | undefined {
  if (accent === "uk") {
    return word.audioUrlUk;
  }
  return word.audioUrlUs || word.audioUrl;
}

/** 按口音解析原生慢速轨文件名（无慢速轨时返回 null，由播放层降速兜底） */
export function resolveSlowFilename(
  word: WordItem,
  accent: PronunciationAccent = "us"
): string | null {
  const file = accent === "uk" ? word.audioFileUkSlow : word.audioFileUsSlow;
  if (!file) return null;
  return parseAudioFilename(file) ? file : null;
}

/** 按口音解析慢速轨 CDN 远程地址 */
export function resolveSlowCdnUrl(
  word: WordItem,
  accent: PronunciationAccent = "us"
): string | undefined {
  return accent === "uk" ? word.audioUrlUkSlow : word.audioUrlUsSlow;
}

/**
 * 四六级与 100 词闪电包词形重合时，复用首包已内置的 Kokoro 文件名（c100_*）。
 */
export function resolveChallengeLemmaBuiltinFilename(
  word: WordItem,
  accent: PronunciationAccent = "us"
): string | null {
  if (word.deckId === "challenge_100" || !isKokoroOnlyDeck(word.deckId)) {
    return null;
  }
  if (!hasBundledKokoroRelease(word.deckId)) {
    return null;
  }
  const file = challengeLemmaBuiltinFile(word.word, accent);
  if (!file || !parseAudioFilename(file)) return null;
  return file;
}
