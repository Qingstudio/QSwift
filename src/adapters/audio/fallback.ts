import type { WordItem } from "@/core/types";
import type { PronunciationAccent } from "@/utils/pronunciation";
import type { AudioMode } from "@/utils/audioMode";
import {
  builtinReachable,
  cacheRemoteAudio,
  getCachedAudioUrl,
} from "./cache";
import { audioCacheKey, type AudioTrack } from "./audioCacheKeys";
import {
  buildHumanAudioUrl,
  buildKokoroAudioUrl,
  getActiveAudioBaseUrl,
  getActiveAudioManifest,
  getHumanAttribution,
  joinBaseUrl,
  hasBundledKokoroRelease,
  isKokoroOnlyDeck,
  kokoroStoragePackCandidates,
  type AudioManifest,
  type HumanAttribution,
} from "./audioManifest";
import { effectiveAudioBaseUrl } from "@/utils/audioMode";
import type { StorageRoot } from "@/core/types";
import {
  resolveCanonicalFilename,
  resolveCdnUrl,
  resolveChallengeLemmaBuiltinFilename,
  resolveSlowCdnUrl,
  resolveSlowFilename,
} from "./wordAudio";

export type AudioSourceKind = "cache" | "builtin" | "cdn" | "tts";

export interface AudioSource {
  kind: AudioSourceKind;
  /** mp3 可播放地址；TTS 时为英文单词文本 */
  target: string;
  filename: string | null;
  /** 该音源对应的口音（TTS 据此选 en-US / en-GB） */
  accent: PronunciationAccent;
  /** 音源轨道：human = 母语者真人录音；kokoro = 统一合成音色 / TTS 兜底 */
  track: AudioTrack;
  /** 该音源对应的双轨缓存 Key（`us:human:{wordId}` / `us:kokoro:{wordId}`） */
  cacheKey: string;
  /** 真人轨道携带 CC 署名元数据（供播放后展示「真人」微标与协议气泡） */
  attribution?: HumanAttribution;
}

function logFallback(msg: string, detail?: unknown): void {
  console.info(`[audio-fallback] ${msg}`, detail ?? "");
}

export type BuildFallbackOpts = {
  accent?: PronunciationAccent;
  /** 缺省 "unified"（只走 Kokoro 轨） */
  mode?: AudioMode;
  /** 当前生效清单（缺省读取模块级生效清单；测试可注入） */
  manifest?: AudioManifest | null;
  /** 离线包 / CDN 基地址（缺省读取模块级生效基地址） */
  baseUrl?: string;
  settings?: StorageRoot["settings"];
  /**
   * normal（默认）= 常速主链；slow = 原生慢速复听轨链（缓存 → 内置 slow → CDN），
   * 不回退 TTS；全部未命中时由 playWord 用常速音源降速兜底。
   */
  variant?: "normal" | "slow";
};

function resolveHumanForWord(
  word: WordItem,
  accent: PronunciationAccent,
  opts: BuildFallbackOpts
): { attr: HumanAttribution; url: string | null } | null {
  const manifest =
    opts.manifest !== undefined ? opts.manifest : getActiveAudioManifest();
  const baseUrl = opts.baseUrl !== undefined ? opts.baseUrl : getActiveAudioBaseUrl();
  const attr = getHumanAttribution(manifest, accent, word.id);
  if (!attr) return null;
  return { attr, url: buildHumanAudioUrl(baseUrl, accent, attr) };
}

/**
 * 双轨隔离的级联降级链：
 * - unified：     缓存(accent,kokoro) → 首包内置(accent) → CDN(accent,kokoro) → TTS(en-US/en-GB)
 * - human_first： 缓存(accent,human) → CDN(accent,human)
 *                 → 缓存(accent,kokoro) → 首包内置(accent) → CDN(accent,kokoro) → TTS
 * 某词无真人录音（或离线/网络均未命中）时无缝回退统一轨道。
 */
export async function buildFallbackSources(
  word: WordItem,
  opts?: BuildFallbackOpts
): Promise<AudioSource[]> {
  const accent: PronunciationAccent = opts?.accent === "uk" ? "uk" : "us";
  const mode: AudioMode = opts?.mode === "human_first" ? "human_first" : "unified";
  const sources: AudioSource[] = [];

  if (opts?.variant === "slow") {
    const slowKey = audioCacheKey(accent, "kokoro_slow", word.id);
    const slowFilename = resolveSlowFilename(word, accent);
    const cachedSlow = await getCachedAudioUrl(slowKey);
    if (cachedSlow) {
      sources.push({
        kind: "cache",
        target: cachedSlow,
        filename: slowFilename,
        accent,
        track: "kokoro_slow",
        cacheKey: slowKey,
      });
    }
    if (slowFilename) {
      const builtinSlow = await builtinReachable(slowFilename, accent, "slow");
      if (builtinSlow) {
        sources.push({
          kind: "builtin",
          target: builtinSlow,
          filename: slowFilename,
          accent,
          track: "kokoro_slow",
          cacheKey: slowKey,
        });
      }
    }
    const slowCdn = resolveSlowCdnUrl(word, accent);
    if (slowCdn) {
      sources.push({
        kind: "cdn",
        target: slowCdn,
        filename: slowFilename,
        accent,
        track: "kokoro_slow",
        cacheKey: slowKey,
      });
    }
    return sources;
  }

  const humanKey = audioCacheKey(accent, "human", word.id);
  const kokoroKey = audioCacheKey(accent, "kokoro", word.id);

  // ---- 第一段：真人轨道（仅 human_first；四六级 / 闪电包不走真人） ----
  if (mode === "human_first" && !isKokoroOnlyDeck(word.deckId)) {
    const human = resolveHumanForWord(word, accent, opts ?? {});
    if (human) {
      const cached = await getCachedAudioUrl(humanKey);
      if (cached) {
        sources.push({
          kind: "cache",
          target: cached,
          filename: human.attr.file,
          accent,
          track: "human",
          cacheKey: humanKey,
          attribution: human.attr,
        });
      }
      if (human.url) {
        sources.push({
          kind: "cdn",
          target: human.url,
          filename: human.attr.file,
          accent,
          track: "human",
          cacheKey: humanKey,
          attribution: human.attr,
        });
      }
    }
  }

  // ---- 第二段：统一 Kokoro 轨道（含 TTS 末级兜底） ----
  const filename = resolveCanonicalFilename(word, accent);
  const cachedKokoro = await getCachedAudioUrl(kokoroKey);
  if (cachedKokoro) {
    sources.push({
      kind: "cache",
      target: cachedKokoro,
      filename,
      accent,
      track: "kokoro",
      cacheKey: kokoroKey,
    });
  }

  if (filename) {
    const builtin = await builtinReachable(filename, accent);
    if (builtin) {
      sources.push({
        kind: "builtin",
        target: builtin,
        filename,
        accent,
        track: "kokoro",
        cacheKey: kokoroKey,
      });
    }
  }

  const lemmaBuiltinFile = resolveChallengeLemmaBuiltinFilename(word, accent);
  if (lemmaBuiltinFile && lemmaBuiltinFile !== filename) {
    const lemmaBuiltin = await builtinReachable(lemmaBuiltinFile, accent);
    if (lemmaBuiltin) {
      sources.push({
        kind: "builtin",
        target: lemmaBuiltin,
        filename: lemmaBuiltinFile,
        accent,
        track: "kokoro",
        cacheKey: kokoroKey,
      });
    }
  }

  const rawCdn = resolveCdnUrl(word, accent);
  const baseUrl =
    opts?.baseUrl !== undefined
      ? opts.baseUrl
      : getActiveAudioBaseUrl() || effectiveAudioBaseUrl(opts?.settings);
  if (rawCdn) {
    const target = /^https?:\/\//i.test(rawCdn)
      ? rawCdn
      : joinBaseUrl(baseUrl, rawCdn);
    if (target) {
      sources.push({
        kind: "cdn",
        target,
        filename,
        accent,
        track: "kokoro",
        cacheKey: kokoroKey,
      });
    }
  } else if (filename && baseUrl && hasBundledKokoroRelease(word.deckId)) {
    for (const packId of kokoroStoragePackCandidates(word.deckId)) {
      const target = buildKokoroAudioUrl(baseUrl, packId, accent, filename);
      if (!target) continue;
      sources.push({
        kind: "cdn",
        target,
        filename,
        accent,
        track: "kokoro",
        cacheKey: kokoroKey,
      });
    }
  }

  if (!isKokoroOnlyDeck(word.deckId)) {
    sources.push({
      kind: "tts",
      target: word.word,
      filename,
      accent,
      track: "kokoro",
      cacheKey: kokoroKey,
    });
  }
  return sources;
}

/**
 * 后台预取单词语音到对应轨道缓存：
 * - human_first 且该词有真人录音 → 预取真人轨；
 * - 否则复用播放降级链解析出的远程 CDN 音源（相对 audioUrl 会拼上镜像/CDN Base），
 *   仅预取完整 http(s) 地址；未配置 Base 时的相对路径直接跳过，避免每组上百个 404。
 */
export async function prefetchWordAudio(
  word: WordItem,
  accent: PronunciationAccent = "us",
  opts?: Pick<BuildFallbackOpts, "mode" | "manifest" | "baseUrl">
): Promise<void> {
  const acc: PronunciationAccent = accent === "uk" ? "uk" : "us";
  const mode: AudioMode = opts?.mode === "human_first" ? "human_first" : "unified";
  try {
    if (mode === "human_first") {
      const human = resolveHumanForWord(word, acc, opts ?? {});
      if (human && human.url) {
        await cacheRemoteAudio(human.url, audioCacheKey(acc, "human", word.id));
        return;
      }
      if (human) return;
    }
    const sources = await buildFallbackSources(word, {
      accent: acc,
      mode,
      manifest: opts?.manifest,
      baseUrl: opts?.baseUrl,
    });
    const remoteTargets = sources
      .filter((s) => s.kind === "cdn" && /^https?:\/\//i.test(s.target))
      .map((s) => ({ target: s.target, cacheKey: s.cacheKey }));
    await Promise.all(
      remoteTargets.map(({ target, cacheKey }) => cacheRemoteAudio(target, cacheKey))
    );
  } catch (e) {
    logFallback("prefetch failed", { wordId: word.id, accent: acc, e });
  }
}
