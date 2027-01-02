import type { WordItem } from "@/core/types";
import { findProgressForWord } from "@/core/storage";
import { initAppStorage } from "@/state/appStorage";
import { phoneticSystemFromSettings, type PronunciationAccent } from "@/utils/pronunciation";
import { audioModeFromSettings, type AudioMode } from "@/utils/audioMode";
import {
  DEFAULT_DOUBLE_READ,
  DEFAULT_READ_GAP_MS,
  DEFAULT_SPEECH_RATE,
  doubleReadFromSettings,
  readGapMsFromSettings,
  resolveWordPlaybackRate,
  resolveSlowRepeatRate,
  speechRateFromSettings,
} from "@/utils/speechRate";
import {
  buildReadingPlan,
  runReadingPlan,
  type ReadingPhase,
} from "@/utils/readingPlan";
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
import {
  getActiveHumanAttribution,
  hasBundledKokoroRelease,
  isKokoroOnlyDeck,
  type HumanAttribution,
} from "./audioManifest";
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
  /**
   * normal（默认）= 常速主链；
   * slow = 原生慢速复听轨（kokoro_slow）优先，缺失时自动回退「常速音源降速播放」。
   */
  variant?: "normal" | "slow";
}

export interface PlayReadingOptions {
  accent?: "us" | "uk";
  mode?: AudioMode;
  /** 覆盖设置中的「双读」开关；领读由 playRepeat 精确控制遍数时传 false */
  doubleRead?: boolean;
  /** 朗读阶段回调：pre / normal / slow / gap / tail */
  onPhase?: (phase: ReadingPhase) => void;
}

export interface PlayReadingResult {
  completed: boolean;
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

/** 朗读序列代号：stop() / 新一次朗读都会让它自增，旧序列据此静默退出 */
let readingToken = 0;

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
  readingToken += 1;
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

/** 只尝试 mp3 音源（不走系统 TTS），供慢速复听降速兜底等场景 */
async function playWordFromMp3Sources(
  word: WordItem,
  opts: {
    accent: PronunciationAccent;
    mode: AudioMode;
    rate?: number;
    onEnded?: () => void;
  }
): Promise<PlayWordResult | null> {
  const sources = await buildFallbackSources(word, {
    accent: opts.accent,
    mode: opts.mode,
    settings: initAppStorage().settings,
  });
  for (const src of sources) {
    if (src.kind === "tts") continue;
    try {
      const ok = await player.playMp3(src.target, {
        onEnded: opts.onEnded,
        rate: opts.rate,
      });
      if (ok) {
        if (src.kind === "cdn") void cacheRemoteAudio(src.target, src.cacheKey);
        publishPlayback(word.id, opts.accent, src.track, src.kind, src.attribution);
        return { track: src.track, kind: src.kind, attribution: src.attribution };
      }
    } catch (e) {
      logAudio("mp3-only source threw", { kind: src.kind, wordId: word.id, e });
    }
  }
  return null;
}

export async function playWord(word: WordItem, opts?: PlayWordOptions): Promise<PlayWordResult> {
  const accent = opts?.accent ?? currentAccent();
  const mode = isKokoroOnlyDeck(word.deckId)
    ? "unified"
    : (opts?.mode ?? currentAudioMode());

  // ---- 原生慢速轨：缓存 → 内置 slow → CDN；全缺失时回退常速降速 ----
  if (opts?.variant === "slow") {
    const slowSources = await buildFallbackSources(word, {
      accent,
      mode,
      variant: "slow",
      settings: initAppStorage().settings,
    });
    for (const src of slowSources) {
      try {
        const ok = await player.playMp3(src.target, { onEnded: opts?.onEnded, rate: 1 });
        if (ok) {
          if (src.kind === "cdn") void cacheRemoteAudio(src.target, src.cacheKey);
          publishPlayback(word.id, accent, src.track, src.kind, src.attribution);
          return { track: src.track, kind: src.kind, attribution: src.attribution };
        }
        logAudio("slow source failed, try next", { kind: src.kind, track: src.track, wordId: word.id });
      } catch (e) {
        logAudio("slow source threw", { kind: src.kind, track: src.track, wordId: word.id, e });
      }
    }
    const slowRate = resolveSlowRepeatRate(
      accent,
      opts?.rate !== undefined && opts.rate < 1 ? opts.rate : currentSpeechRate()
    );
    const mp3Only = await playWordFromMp3Sources(word, {
      accent,
      mode,
      rate: slowRate,
      onEnded: opts?.onEnded,
    });
    if (mp3Only) {
      return mp3Only;
    }
    logAudio("slow step: no kokoro mp3; skip TTS to keep voice consistent", {
      wordId: word.id,
    });
    return { track: "kokoro", kind: "cdn" };
  }

  // 英音 normal 已烤入 0.85 学习者语速：默认语速档下以 1× 播放，避免双重放慢
  const rate = resolveWordPlaybackRate(accent, "normal", opts?.rate);
  if (mode === "human_first") {
    // 首次进入 human_first 时兜底拉一次清单（已加载则立即返回；失败静默→回退 Kokoro）
    await ensureManifestLoaded({ timeoutMs: 2500 });
  }
  const sources = await buildFallbackSources(word, {
    accent,
    mode,
    settings: initAppStorage().settings,
  });
  for (const src of sources) {
    try {
      if (src.kind === "tts") {
        if (isKokoroOnlyDeck(word.deckId)) {
          logAudio("kokoro-only deck: skip system TTS", { wordId: word.id });
          break;
        }
        await speakWord(src.target, {
          onEnded: opts?.onEnded,
          accent: src.accent ?? accent,
          rate,
        });
        publishPlayback(word.id, accent, "kokoro", "tts");
        return { track: "kokoro", kind: "tts" };
      }
      const ok = await player.playMp3(src.target, {
        onEnded: opts?.onEnded,
        rate,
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
  if (!isKokoroOnlyDeck(word.deckId)) {
    await speakWord(word.word, { onEnded: opts?.onEnded, accent, rate });
    publishPlayback(word.id, accent, "kokoro", "tts");
    return { track: "kokoro", kind: "tts" };
  }
  logAudio("kokoro-only deck: all mp3 sources missed; silent", { wordId: word.id });
  return { track: "kokoro", kind: "cdn" };
}

function currentSpeechRate(): number {
  try {
    return speechRateFromSettings(initAppStorage().settings);
  } catch {
    return DEFAULT_SPEECH_RATE;
  }
}

function readReadingConfig(): {
  speechRate: number;
  doubleRead: boolean;
  readGapMs: number;
} {
  try {
    const { settings } = initAppStorage();
    return {
      speechRate: speechRateFromSettings(settings),
      doubleRead: doubleReadFromSettings(settings),
      readGapMs: readGapMsFromSettings(settings),
    };
  } catch {
    return {
      speechRate: DEFAULT_SPEECH_RATE,
      doubleRead: DEFAULT_DOUBLE_READ,
      readGapMs: DEFAULT_READ_GAP_MS,
    };
  }
}

function isNewWordForReading(word: WordItem): boolean {
  try {
    return !findProgressForWord(initAppStorage().progress, word);
  } catch {
    return false;
  }
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 按设置执行一次完整发音节奏（C 方案）：
 * 单读：点一下即读；双读：预备 0.3s → 常速 → 留白 → 慢速复听 → 尾留白。
 * 新词先慢后常，已学过的词先常后慢。stop() / 再次调用会立即取消当前序列。
 */
export async function playWordReading(
  word: WordItem,
  opts?: PlayReadingOptions
): Promise<PlayReadingResult> {
  const accent = opts?.accent ?? currentAccent();
  const mode = opts?.mode;
  const token = ++readingToken;
  const { speechRate, doubleRead, readGapMs } = readReadingConfig();
  /** 四六级词书：与闪电包同音色，仅 Kokoro 常速一遍（不跑慢速 / 系统音） */
  const effectiveDoubleRead =
    (opts?.doubleRead ?? doubleRead) && !hasBundledKokoroRelease(word.deckId);
  const plan = buildReadingPlan({
    speechRate,
    doubleRead: effectiveDoubleRead,
    isNewWord: isNewWordForReading(word),
    readGapMs,
  });
  const completed = await runReadingPlan(plan, {
    play: async (step) => {
      if (token !== readingToken) return;
      try {
        await playWord(word, {
          accent,
          mode,
          rate: step.rate,
          variant: step.kind === "slow" ? "slow" : "normal",
        });
      } catch (e) {
        logAudio("reading step failed", { wordId: word.id, step: step.kind, e });
      }
    },
    sleep: waitMs,
    isCancelled: () => token !== readingToken,
    onPhase: opts?.onPhase,
  });
  return { completed };
}

/** 只读慢速一遍（慢读按钮 / 跟读卡顿时的即时复听） */
export async function playWordSlow(
  word: WordItem,
  opts?: { accent?: "us" | "uk"; mode?: AudioMode }
): Promise<PlayWordResult> {
  return playWord(word, { accent: opts?.accent, mode: opts?.mode, variant: "slow", rate: 1 });
}

/** 预取并发上限：整组最多 100 词，避免一次性打满连接/缓存写入 */
const PREFETCH_CONCURRENCY = 6;

/** 后台受限并发预取一组词的音频（按当前音源模式选择轨道） */
export async function prefetchGroup(words: WordItem[]): Promise<void> {
  const accent = currentAccent();
  const mode = currentAudioMode();
  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (cursor < words.length) {
      const word = words[cursor];
      cursor += 1;
      try {
        await prefetchWordAudio(word, accent, { mode });
      } catch {
        /* 单条预取失败不影响其余词 */
      }
    }
  };
  const workerCount = Math.max(1, Math.min(PREFETCH_CONCURRENCY, words.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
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
  readingToken = 0;
}