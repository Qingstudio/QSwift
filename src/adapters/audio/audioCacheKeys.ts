import type { AudioMode } from "@/utils/audioMode";
import type { PronunciationAccent } from "@/utils/pronunciation";

/** 音源轨道：kokoro = 统一合成音色；kokoro_slow = 原生慢速复听轨；human = 母语者真人录音 */
export type AudioTrack = "kokoro" | "kokoro_slow" | "human";

export const AUDIO_TRACKS: readonly AudioTrack[] = ["kokoro", "kokoro_slow", "human"];

const TRACK_IDS: readonly AudioTrack[] = ["kokoro", "kokoro_slow", "human"];

/**
 * 三轨隔离的本地缓存 Key：口音 + 轨道 + wordId。
 * 例：`us:human:c4_0001` / `us:kokoro:c4_0001` / `us:kokoro_slow:c4_0001`，各轨道互不覆盖。
 */
export function audioCacheKey(
  accent: PronunciationAccent,
  track: AudioTrack,
  wordId: string
): string {
  const acc: PronunciationAccent = accent === "uk" ? "uk" : "us";
  const t: AudioTrack = TRACK_IDS.includes(track) ? track : "kokoro";
  return `${acc}:${t}:${wordId}`;
}

export function parseAudioCacheKey(
  key: string
):
  | { accent: PronunciationAccent; track: AudioTrack; wordId: string }
  | null {
  const first = key.indexOf(":");
  const second = first >= 0 ? key.indexOf(":", first + 1) : -1;
  if (first < 0 || second < 0) return null;
  const accent = key.slice(0, first);
  const track = key.slice(first + 1, second);
  const wordId = key.slice(second + 1);
  if (accent !== "us" && accent !== "uk") return null;
  if (!TRACK_IDS.includes(track as AudioTrack)) return null;
  if (!wordId) return null;
  return { accent, track: track as AudioTrack, wordId };
}

/**
 * 给定口音/轨道/模式，返回该词允许使用的轨道顺序（human_first 时先真人后统一）。
 * 慢速复听轨不参与主轨道降级链，由 playWord(variant:"slow") 单独查询。
 */
export function trackOrderForMode(mode: AudioMode): AudioTrack[] {
  return mode === "human_first" ? ["human", "kokoro"] : ["kokoro"];
}

export function packCacheKey(
  packId: string,
  accent: PronunciationAccent,
  track: AudioTrack
): string {
  return `${packId}:${accent}:${track}`;
}
