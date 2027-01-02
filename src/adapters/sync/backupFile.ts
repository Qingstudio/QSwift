import {
  exportStorageJson,
  importStorageJson,
  previewStorageImport,
  type ImportPreview,
} from "@/core/backup";
import { migrateLemmaProgress } from "@/adapters/storage/migrateLemmaProgress";
import { persistStorageRoot } from "@/adapters/storage";
import { loadStorageRoot, type StorageIO } from "@/core/storage";
import type { StorageRoot } from "@/core/types";
import { formatImportPreviewLine } from "@/core/importStorage";
import { writeProgressSnapshot, verifyProgressSnapshot } from "./storageSidecar";

export function backupFilenameForDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `vocab-backup-${y}${m}${day}.json`;
}

export function buildBackupJson(root: StorageRoot): string {
  return exportStorageJson(root);
}

export type ImportBackupResult =
  | { ok: true; root: StorageRoot; progressCount: number }
  | { ok: false; error: string };

export type ImportBackupPreviewResult =
  | { ok: true; root: StorageRoot; preview: ImportPreview; summary: string }
  | { ok: false; error: string };

export function previewBackupFromJson(
  raw: string,
  current: StorageRoot
): ImportBackupPreviewResult {
  const parsed = previewStorageImport(raw, current);
  if (!parsed.ok) {
    return parsed;
  }
  const { root: migrated } = migrateLemmaProgress(parsed.root);
  return {
    ok: true,
    root: migrated,
    preview: parsed.preview,
    summary: formatImportPreviewLine(parsed.preview),
  };
}

function finalizeImportedRoot(root: StorageRoot): StorageRoot {
  return migrateLemmaProgress(root).root;
}

export function importBackupFromJson(
  io: StorageIO,
  raw: string,
  current: StorageRoot
): ImportBackupResult {
  const preview = previewBackupFromJson(raw, current);
  if (!preview.ok) {
    return { ok: false, error: preview.error };
  }
  const latest = loadStorageRoot(io) ?? current;
  if (latest.progressUpdatedAt > current.progressUpdatedAt) {
    return {
      ok: false,
      error: "本地进度已更新，请重新确认导入",
    };
  }
  writeProgressSnapshot(io, current);
  if (!verifyProgressSnapshot(io, current)) {
    return { ok: false, error: "无法创建恢复快照，已取消导入" };
  }
  const root = finalizeImportedRoot(preview.root);
  persistStorageRoot(io, root);
  return {
    ok: true,
    root,
    progressCount: root.progress.length,
  };
}

export { formatImportPreviewLine };

/** H5：触发浏览器下载 */
export function downloadBackupH5(filename: string, json: string): void {
  if (typeof document === "undefined") {
    return;
  }
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** App：写入私有文档目录（用户可在文件管理器中分享） */
export function saveBackupApp(filename: string, json: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const plusRef = (globalThis as { plus?: PlusIo }).plus;
    if (!plusRef?.io) {
      reject(new Error("仅 App 端可用"));
      return;
    }
    plusRef.io.requestFileSystem(
      plusRef.io.PRIVATE_DOC,
      (fs) => {
        fs.root.getFile(
          filename,
          { create: true },
          (entry) => {
            entry.createWriter((writer) => {
              writer.onwriteend = () => {
                resolve(entry.fullPath);
              };
              writer.write(json);
            }, reject);
          },
          reject
        );
      },
      reject
    );
  });
}

interface PlusIo {
  io: {
    PRIVATE_DOC: number;
    requestFileSystem: (
      type: number,
      success: (fs: PlusFs) => void,
      fail: (e: unknown) => void
    ) => void;
  };
}

interface PlusFs {
  root: {
    getFile: (
      path: string,
      options: { create: boolean },
      success: (entry: PlusFileEntry) => void,
      fail: (e: unknown) => void
    ) => void;
  };
}

interface PlusFileEntry {
  fullPath: string;
  createWriter: (
    success: (writer: { write: (data: string) => void; onwriteend: () => void }) => void,
    fail?: (e: unknown) => void
  ) => void;
}