/** 音频文件命名：{wordId}_{hash6}.mp3（SPEC §4.1） */

const FILENAME_RE = /^(.+)_([a-f0-9]{6})\.mp3$/i;

export function buildAudioFilename(wordId: string, hash6: string): string {
  const h = hash6.toLowerCase();
  if (!/^[a-f0-9]{6}$/.test(h)) {
    throw new Error(`INVALID_HASH6:${hash6}`);
  }
  return `${wordId}_${h}.mp3`;
}

export function parseAudioFilename(
  filename: string
): { wordId: string; hash6: string } | null {
  const base = filename.replace(/^.*[/\\]/, "");
  const m = FILENAME_RE.exec(base);
  if (!m) return null;
  return { wordId: m[1], hash6: m[2].toLowerCase() };
}

/** 从 CDN URL 末段解析标准文件名 */
export function filenameFromAudioUrl(audioUrl: string): string | null {
  try {
    const path = new URL(audioUrl, "https://placeholder.local").pathname;
    const base = path.split("/").pop() ?? "";
    return parseAudioFilename(base) ? base : null;
  } catch {
    const base = audioUrl.split("/").pop()?.split("?")[0] ?? "";
    return parseAudioFilename(base) ? base : null;
  }
}