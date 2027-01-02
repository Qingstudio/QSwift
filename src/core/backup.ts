import {
  buildImportPreview,
  normalizeImportedRoot,
  parseImportJson,
  type ImportPreview,
} from "./importStorage";
import { assertStorageRoot } from "./storage";
import type { StorageRoot } from "./types";

export function exportStorageJson(root: StorageRoot): string {
  assertStorageRoot(root);
  return JSON.stringify(root);
}

export interface ImportResult {
  ok: true;
  root: StorageRoot;
}

export interface ImportFailure {
  ok: false;
  error: string;
}

export type { ImportPreview };

export function importStorageJson(
  raw: string,
  opts?: {
    localDeviceId?: string;
    localRoot?: StorageRoot;
  }
): ImportResult | ImportFailure {
  const parsed = parseImportJson(raw);
  if (!parsed.ok) {
    return parsed;
  }
  const deviceId =
    opts?.localDeviceId ??
    (typeof (parsed.value as { deviceId?: string })?.deviceId === "string"
      ? (parsed.value as { deviceId: string }).deviceId
      : "");
  if (!deviceId) {
    return { ok: false, error: "Missing deviceId" };
  }
  const normalized = normalizeImportedRoot(parsed.value, {
    localDeviceId: deviceId,
    localSettings: opts?.localRoot?.settings,
    localSettingsUpdatedAt: opts?.localRoot?.settingsUpdatedAt,
  });
  if (!normalized.ok) {
    return normalized;
  }
  try {
    assertStorageRoot(normalized.root);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Validation failed";
    return { ok: false, error: message };
  }
  return { ok: true, root: normalized.root };
}

export function previewStorageImport(
  raw: string,
  current: StorageRoot
): (ImportResult & { preview: ImportPreview }) | ImportFailure {
  const result = importStorageJson(raw, {
    localDeviceId: current.deviceId,
    localRoot: current,
  });
  if (!result.ok) {
    return result;
  }
  return {
    ...result,
    preview: buildImportPreview(result.root, current),
  };
}