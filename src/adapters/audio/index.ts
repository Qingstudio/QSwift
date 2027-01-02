import type { WordItem } from "@/core/types";
import { initAppStorage } from "@/state/appStorage";
import { phoneticSystemFromSettings } from "@/utils/pronunciation";
import { audioModeFromSettings, type AudioMode } from "@/utils/audioMode";
import { buildFallbackSources, prefetchWordAudio, type AudioSourceKind } from "./fallback";
import { SingletonPlayer } from "./singletonPlayer";
import { speakWord } from "./tts";
import { resolveCanonicalFilename } from "./wordAudio";
import {
  builtinReachable,
  cacheRemoteAudio,
  getCachedAudioUrl,
} from "./cache";
import { audioCacheKey, type AudioTrack } from "./audioCacheKeys";
import { getActiveHumanAttribution, type HumanAttribution } from "./audioManifest";
import { publishPlayback } from "./playbackState";
import { ensureManifestLoaded } from "./offlineManager";
import {
  phoneticsAudioFilename,
  type PhoneticsAudioKind,
} from "@/utils/phoneticsAudio";

export type { AudioSource, AudioSourceKind } from "./fallback";
export { audioCacheKey } from "./audioCacheKeys";
export {
  buildAudioFilename,
  parseAudioFilename,
  filenameFromAudioUrl,
} from "./audioFilename";
export { resolveCanonicalFilename } from "./wordAudio";

export interface PlayWordOptions {
  onEnded?: () => void;
  rate?: number;
  accent?: "us" | "uk";
  /** 覆盖设置中的音源模式（缺省读 settings.audioMode） */
  mode?: AudioMode;
}

export interface PlayWordResult {
  track: AudioTrack;
  kind: AudioSourceKind;
  attribution?: HumanAttribution;
}

export interface ResolvedLocalPath {
  /** 优先可播 mp3；否则 null 表示将走 TTS */
  mp3Url: string | null;
  filename: string | null;
  origin: "cache" | "builtin" | null;
  track: AudioTrack;
}

const player = new SingletonPlayer();

let prefetchNextPromise: Promise<ResolvedLocalPath | null> | null = null;

function logAudio(msg: string, detail?: unknown): void {
  console.info(`[audio] ${msg}`, detail ?? "");
}

/**
 * 解析本地可播路径（CDN/TTS 不算「本地」）：
 * human_first 时优先真人轨缓存 → Kokoro 轨缓存 → 首包 builtin。
 */
export async function resolveLocalPath(
  word: WordItem,
  accent?: PlayWordOptions["accent"],
  mode?: AudioMode
): Promise<ResolvedLocalPath> {
  const acc = accent ?? currentAccent();
  const m = mode ?? currentAudioMode();

  if (m === "human_first" && getActiveHumanAttribution(acc, word.id)) {
    const humanCached = await getCachedAudioUrl(audioCacheKey(acc, "human", word.id));
    if (humanCached) {
      return {
        mp3Url: humanCached,
        filename: getActiveHumanAttribution(acc, word.id)?.file ?? null,
        origin: "cache",
        track: "human",
      };
    }
  }

  const filename = resolveCanonicalFilename(word, acc);
  const cachedKokoro = await getCachedAudioUrl(audioCacheKey(acc, "kokoro", word.id));
  if (cachedKokoro) {
    return { mp3Url: cachedKokoro, filename, origin: "cache", track: "kokoro" };
  }
  if (!filename) {
    return { mp3Url: null, filename: null, origin: null, track: "kokoro" };
  }

  const builtin = await builtinReachable(filename, acc);
  if (builtin) {
    return { mp3Url: builtin, filename, origin: "builtin", track: "kokoro" };
  }

  return { mp3Url: null, filename, origin: null, track: "kokoro" };
}

export function stop(): void {
  player.stop();
  prefetchNextPromise = null;
}

/** 音标课堂等：无词库条目时直接 TTS 播例词 */
function currentAccent() {
  try {
    const root = initAppStorage();
    return phoneticSystemFromSettings(root.settings);
  } catch {
    return "us" as const;
  }
}

function currentAudioMode(): AudioMode {
  try {
    const root = initAppStorage();
    return audioModeFromSettings(root.settings);
  } catch {
    return "unified" as const;
  }
}

export async function playSpokenText(text: string, opts?: PlayWordOptions): Promise<void> {
  stop();
  const accent = opts?.accent ?? currentAccent();
  await speakWord(text, {
    onEnded: opts?.onEnded,
    accent,
    rate: opts?.rate,
  });
}

/**
 * 音标课堂：优先播放内置双口音 Kokoro mp3（us/uk 严格隔离），
 * 未命中或播放失败时回退系统 TTS（en-US / en-GB）。
 */
export async function playPhoneticsAudio(
  kind: PhoneticsAudioKind,
  text: string,
  opts?: PlayWordOptions
): Promise<void> {
  stop();
  const accent = opts?.accent ?? currentAccent();
  const filename = phoneticsAudioFilename(kind, text, accent);
  if (filename) {
    try {
      const url = await builtinReachable(filename, accent);
      if (url) {
        const ok = await player.playMp3(url, {
          onEnded: opts?.onEnded,
          rate: opts?.rate,
        });
        if (ok) return;
        logAudio("phonetics mp3 failed, fallback tts", { kind, text, accent });
      }
    } catch (e) {
      logAudio("phonetics mp3 threw, fallback tts", { kind, text, accent, e });
    }
  }
  await speakWord(text, {
    onEnded: opts?.onEnded,
    accent,
    rate: opts?.rate,
  });
}

export async function playWord(word: WordItem, opts?: PlayWordOptions): Promise<PlayWordResult> {
  const accent = opts?.accent ?? currentAccent();
  const mode = opts?.mode ?? currentAudioMode();
  if (mode === "human_first") {
    // 首次进入 human_first 时兜底拉一次清单（已加载则立即返回；失败静默→回退 Kokoro）
    await ensureManifestLoaded({ timeoutMs: 2500 });
  }
  const sources = await buildFallbackSources(word, { accent, mode });
  for (const src of sources) {
    try {
      if (src.kind === "tts") {
        await speakWord(src.target, {
          onEnded: opts?.onEnded,
          accent: src.accent ?? accent,
        });
        publishPlayback(word.id, accent, "kokoro", "tts");
        return { track: "kokoro", kind: "tts" };
      }
      const ok = await player.playMp3(src.target, {
        onEnded: opts?.onEnded,
      });
      if (ok) {
        if (src.kind === "cdn") {
          // 边学边缓：在线流式播放成功的单条音频自动写入对应轨道缓存
          void cacheRemoteAudio(src.target, src.cacheKey);
        }
        publishPlayback(word.id, accent, src.track, src.kind, src.attribution);
        return { track: src.track, kind: src.kind, attribution: src.attribution };
      }
      logAudio("source failed, try next", { kind: src.kind, track: src.track, wordId: word.id });
    } catch (e) {
      logAudio("source threw", { kind: src.kind, track: src.track, e });
    }
  }
  await speakWord(word.word, { onEnded: opts?.onEnded, accent });
  publishPlayback(word.id, accent, "kokoro", "tts");
  return { track: "kokoro", kind: "tts" };
}

/** 后台并发预取一组词的 CDN 音频（按当前音源模式选择轨道） */
export async function prefetchGroup(words: WordItem[]): Promise<void> {
  const accent = currentAccent();
  const mode = currentAudioMode();
  const tasks = words.map((w) => prefetchWordAudio(w, accent, { mode }));
  await Promise.allSettled(tasks);
}

/** 播放当前词时预解析下一词本地路径（SPEC §4.4） */
export function schedulePrefetchNextPath(nextWord: WordItem | null | undefined): void {
  if (!nextWord) {
    prefetchNextPromise = null;
    return;
  }
  prefetchNextPromise = resolveLocalPath(nextWord, currentAccent(), currentAudioMode());
}

export function getPrefetchNextPathPromise(): Promise<ResolvedLocalPath | null> | null {
  return prefetchNextPromise;
}

/** 供 P06 列表领读：连续切词前调用 */
export function setPlaybackContext(words: WordItem[], currentIndex: number): void {
  const next = words[currentIndex + 1];
  schedulePrefetchNextPath(next ?? null);
}

/** 测试钩子 */
export function __getPlayerForTests(): SingletonPlayer {
  return player;
}

export function __resetAudioForTests(): void {
  player.resetForTests();
  prefetchNextPromise = null;
}