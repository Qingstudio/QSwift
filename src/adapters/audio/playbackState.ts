import { ref } from "vue";
import type { AudioSourceKind } from "./fallback";
import type { AudioTrack } from "./audioCacheKeys";
import type { HumanAttribution } from "./audioManifest";
import type { PronunciationAccent } from "@/utils/pronunciation";

export interface LastPlayback {
  wordId: string;
  accent: PronunciationAccent;
  track: AudioTrack;
  kind: AudioSourceKind;
  /** 实际播放真人录音时的 CC 署名信息 */
  attribution?: HumanAttribution;
  at: number;
}

/** 最近一次实际播放命中的音源（供「真人」微标与署名气泡响应式展示） */
export const lastPlayback = ref<LastPlayback | null>(null);

export function publishPlayback(
  wordId: string,
  accent: PronunciationAccent,
  track: AudioTrack,
  kind: AudioSourceKind,
  attribution?: HumanAttribution
): void {
  lastPlayback.value = { wordId, accent, track, kind, attribution, at: Date.now() };
}

export function clearPlayback(): void {
  lastPlayback.value = null;
}

/** 某个词当前是否以「真人」音源播放（仅主轨道为 human 时返回署名） */
export function humanAttributionForPlayback(
  wordId: string | null | undefined
): HumanAttribution | null {
  const last = lastPlayback.value;
  if (!last || !wordId || last.wordId !== wordId || last.track !== "human") return null;
  return last.attribution ?? null;
}
