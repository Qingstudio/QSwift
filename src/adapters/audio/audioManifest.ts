import type { AudioTrack } from "./audioCacheKeys";
import type { PronunciationAccent } from "@/utils/pronunciation";

/**
 * 版本化离线音频清单 `audio_manifest.json` 的解析、状态判定与查询。
 * 纯函数 + 一个轻量「当前生效清单」模块状态；不发网络请求（拉取见 offlineManager.ts）。
 */

export type AudioAccent = PronunciationAccent;

export interface ManifestPack {
  packId: string;
  accent: AudioAccent;
  track: AudioTrack;
  wordCount: number;
  fileCount: number;
  expectedWordCount: number;
  /** 是否覆盖词包全部词条（部分包为 false） */
  complete: boolean;
  byteSize: number;
  sha256: string;
  /** 相对清单基地址的下载地址，如 audio_cet4_core_us_kokoro.zip */
  url: string;
  license?: string;
}

export interface HumanAttribution {
  /** 相对 human/{accent}/ 的文件名：{wordId}_{hash6}.mp3 */
  file: string;
  hash6: string;
  word?: string;
  speaker: string;
  sourceFile: string;
  sourceUrl?: string;
  license: string;
  licenseUrl?: string;
}

export interface AudioManifest {
  schemaVersion: number;
  generatedAt?: string;
  packs: ManifestPack[];
  humanAttribution: Partial<Record<AudioAccent, Record<string, HumanAttribution>>>;
}

export type ManifestStatus = "missing" | "invalid" | "ready";

export interface ManifestState {
  status: ManifestStatus;
  manifest: AudioManifest | null;
  error?: string;
}

export type ParseResult =
  | { ok: true; manifest: AudioManifest }
  | { ok: false; error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isAccent(v: unknown): v is AudioAccent {
  return v === "us" || v === "uk";
}

function isTrack(v: unknown): v is AudioTrack {
  return v === "kokoro" || v === "human" || v === "kokoro_slow";
}

const SHA256_RE = /^[a-f0-9]{64}$/i;

function parsePack(raw: unknown): ManifestPack | null {
  if (!isRecord(raw)) return null;
  const packId = raw.packId;
  const accent = raw.accent;
  const track = raw.track;
  const url = raw.url;
  if (typeof packId !== "string" || !packId) return null;
  if (!isAccent(accent) || !isTrack(track)) return null;
  if (typeof url !== "string" || !url) return null;
  const sha256 = typeof raw.sha256 === "string" ? raw.sha256 : "";
  if (sha256 && !SHA256_RE.test(sha256)) return null;
  const wordCount = Number(raw.wordCount);
  const byteSize = Number(raw.byteSize);
  if (!Number.isFinite(wordCount) || wordCount < 0) return null;
  if (!Number.isFinite(byteSize) || byteSize < 0) return null;
  const fileCount = Number.isFinite(Number(raw.fileCount)) ? Number(raw.fileCount) : wordCount;
  const expectedWordCount = Number.isFinite(Number(raw.expectedWordCount))
    ? Number(raw.expectedWordCount)
    : wordCount;
  return {
    packId,
    accent,
    track,
    wordCount,
    fileCount,
    expectedWordCount,
    complete: raw.complete === true || wordCount >= expectedWordCount,
    byteSize,
    sha256: sha256.toLowerCase(),
    url,
    license: typeof raw.license === "string" ? raw.license : undefined,
  };
}

function parseAttributionEntry(raw: unknown): HumanAttribution | null {
  if (!isRecord(raw)) return null;
  const file = raw.file;
  if (typeof file !== "string" || !file) return null;
  const hash6 = typeof raw.hash6 === "string" ? raw.hash6 : extractHash6(file);
  const speaker = typeof raw.speaker === "string" && raw.speaker ? raw.speaker : "Unknown speaker";
  const license = typeof raw.license === "string" && raw.license ? raw.license : "CC BY-SA 4.0";
  if (typeof raw.sourceFile !== "string" || !raw.sourceFile) return null;
  return {
    file,
    hash6,
    word: typeof raw.word === "string" ? raw.word : undefined,
    speaker,
    sourceFile: raw.sourceFile,
    sourceUrl: typeof raw.sourceUrl === "string" ? raw.sourceUrl : undefined,
    license,
    licenseUrl: typeof raw.licenseUrl === "string" ? raw.licenseUrl : undefined,
  };
}

function extractHash6(filename: string): string {
  const m = /_([a-f0-9]{6})\.mp3$/i.exec(filename);
  return m ? m[1].toLowerCase() : "";
}

function parseHumanAttribution(
  raw: unknown
): Partial<Record<AudioAccent, Record<string, HumanAttribution>>> {
  if (!isRecord(raw)) return {};
  const out: Partial<Record<AudioAccent, Record<string, HumanAttribution>>> = {};
  for (const accent of ["us", "uk"] as const) {
    const bucket = raw[accent];
    if (!isRecord(bucket)) continue;
    const entries: Record<string, HumanAttribution> = {};
    for (const [wordId, value] of Object.entries(bucket)) {
      const parsed = parseAttributionEntry(value);
      if (parsed) entries[wordId] = parsed;
    }
    out[accent] = entries;
  }
  return out;
}

/** 解析清单原始内容（字符串或已解析对象），校验结构并规整可选字段 */
export function parseAudioManifest(raw: unknown): ParseResult {
  if (raw == null || raw === "") {
    return { ok: false, error: "missing manifest" };
  }
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return { ok: false, error: "manifest is not valid JSON" };
    }
  }
  if (!isRecord(value)) {
    return { ok: false, error: "manifest must be a JSON object" };
  }
  if (value.schemaVersion !== 1) {
    return { ok: false, error: `unsupported manifest schemaVersion: ${String(value.schemaVersion)}` };
  }
  if (!Array.isArray(value.packs)) {
    return { ok: false, error: "manifest.packs must be an array" };
  }
  const packs: ManifestPack[] = [];
  const seen = new Set<string>();
  for (const rawPack of value.packs) {
    const pack = parsePack(rawPack);
    if (!pack) continue;
    const key = `${pack.packId}:${pack.accent}:${pack.track}`;
    if (seen.has(key)) continue;
    seen.add(key);
    packs.push(pack);
  }
  const manifest: AudioManifest = {
    schemaVersion: 1,
    generatedAt: typeof value.generatedAt === "string" ? value.generatedAt : undefined,
    packs,
    humanAttribution: parseHumanAttribution(value.humanAttribution),
  };
  return { ok: true, manifest };
}

/**
 * 清单状态解析（供 UI / 离线管理器使用）：
 * missing = 尚未拉取或远端不存在；invalid = 内容不合法；ready = 可用。
 */
export function resolveManifestState(raw: unknown): ManifestState {
  if (raw == null) {
    return { status: "missing", manifest: null };
  }
  const result = parseAudioManifest(raw);
  if (!result.ok) {
    return { status: "invalid", manifest: null, error: result.error };
  }
  return { status: "ready", manifest: result.manifest };
}

export function findManifestPack(
  manifest: AudioManifest | null | undefined,
  packId: string,
  accent: AudioAccent,
  track: AudioTrack
): ManifestPack | null {
  if (!manifest) return null;
  return (
    manifest.packs.find(
      (p) => p.packId === packId && p.accent === accent && p.track === track
    ) ?? null
  );
}

export function getHumanAttribution(
  manifest: AudioManifest | null | undefined,
  accent: AudioAccent,
  wordId: string
): HumanAttribution | null {
  if (!manifest) return null;
  const bucket = manifest.humanAttribution[accent];
  return bucket?.[wordId] ?? null;
}

export function joinBaseUrl(baseUrl: string, rel: string): string {
  if (!rel) return "";
  if (/^https?:\/\//i.test(rel)) return rel;
  const base = (baseUrl ?? "").trim().replace(/\/+$/, "");
  const path = rel.replace(/^\/+/, "");
  if (!base) return path;
  return `${base}/${path}`;
}

export function buildManifestUrl(baseUrl: string): string {
  return joinBaseUrl(baseUrl, "audio_manifest.json");
}

export function buildPackDownloadUrl(baseUrl: string, pack: Pick<ManifestPack, "url">): string {
  return joinBaseUrl(baseUrl, pack.url);
}

/** 真人录音的在线地址：{base}/human/{accent}/{file}；base 未配置时返回 null（仅离线包/缓存可用） */
export function buildHumanAudioUrl(
  baseUrl: string,
  accent: AudioAccent,
  attr: Pick<HumanAttribution, "file">
): string | null {
  const base = (baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!base || !attr.file) return null;
  return `${base}/human/${accent}/${attr.file}`;
}

/** Kokoro 统一音色在线地址：{base}/kokoro/{packId}/{accent}/{filename} */
export function buildKokoroAudioUrl(
  baseUrl: string,
  packId: string,
  accent: AudioAccent,
  filename: string
): string | null {
  const base = (baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!base || !packId || !filename) return null;
  return `${base}/kokoro/${packId}/${accent}/${filename}`;
}

const KOKORO_PACK_CANDIDATES: Record<string, readonly string[]> = {
  cet4_core: ["cet4_full"],
  cet4_full: ["cet4_full"],
  cet6_inc: ["cet6_inc"],
  cet6_full: ["cet6_inc", "cet4_full"],
  kaoyan_full: ["kaoyan_full"],
};

export function kokoroStoragePackCandidates(deckId: string): readonly string[] {
  return KOKORO_PACK_CANDIDATES[deckId] ?? [deckId];
}

/**
 * 已随首包内置的离线语音包（无需下载、不可删除缓存）：
 * 四六级、考研美/英音 Kokoro 统一包全部打进 static/audio/builtin/{us,uk}/。
 */
const BUILTIN_OFFLINE_PACK_KEYS: ReadonlySet<string> = new Set([
  "cet4_full:us:kokoro",
  "cet4_full:uk:kokoro",
  "cet6_inc:us:kokoro",
  "cet6_inc:uk:kokoro",
  "kaoyan_full:us:kokoro",
  "kaoyan_full:uk:kokoro",
]);

export function isBuiltinOfflinePack(
  pack: Pick<ManifestPack, "packId" | "accent" | "track">
): boolean {
  return BUILTIN_OFFLINE_PACK_KEYS.has(`${pack.packId}:${pack.accent}:${pack.track}`);
}

export function hasBundledKokoroRelease(deckId: string): boolean {
  return deckId in KOKORO_PACK_CANDIDATES;
}

/** 与 100 词闪电包一致：只播 Kokoro 统一音色，禁止真人轨 / 系统 TTS 兜底 */
export function isKokoroOnlyDeck(deckId: string): boolean {
  return deckId === "challenge_100" || hasBundledKokoroRelease(deckId);
}

// ---------------------------------------------------------------------------
// 当前生效清单（模块级状态，播放链路同步读取）
// ---------------------------------------------------------------------------

let activeManifest: AudioManifest | null = null;
let activeBaseUrl = "";

export function setActiveAudioManifest(
  manifest: AudioManifest | null,
  baseUrl = ""
): void {
  activeManifest = manifest;
  activeBaseUrl = (baseUrl ?? "").trim().replace(/\/+$/, "");
}

export function getActiveAudioManifest(): AudioManifest | null {
  return activeManifest;
}

export function getActiveAudioBaseUrl(): string {
  return activeBaseUrl;
}

export function getActiveHumanAttribution(
  accent: AudioAccent,
  wordId: string
): HumanAttribution | null {
  return getHumanAttribution(activeManifest, accent, wordId);
}
