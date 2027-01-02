import { ALLOWED_DECK_IDS } from "./constants";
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

export function importStorageJson(raw: string): ImportResult | ImportFailure {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Invalid JSON" };
  }
  try {
    const root = assertStorageRoot(parsed);
    if (!ALLOWED_DECK_IDS.has(root.settings.deckId)) {
      return { ok: false, error: "Invalid deckId" };
    }
    return { ok: true, root };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Validation failed";
    return { ok: false, error: message };
  }
}