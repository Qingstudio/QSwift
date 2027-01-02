import type { StorageIO } from "../storage";
import { isCustomDeckId } from "../constants";
import type { DeckMeta } from "../types";

export const CUSTOM_DECKS_STORAGE_KEY = "vocab.customDecks.v1";

export interface CustomDeckRecord {
  id: string;
  name: string;
  wordIds: string[];
  createdAt: number;
}

function isRecord(v: unknown): v is CustomDeckRecord {
  if (!v || typeof v !== "object") return false;
  const r = v as CustomDeckRecord;
  return (
    typeof r.id === "string" &&
    isCustomDeckId(r.id) &&
    typeof r.name === "string" &&
    r.name.trim().length > 0 &&
    Array.isArray(r.wordIds) &&
    r.wordIds.every((id) => typeof id === "string" && id.length > 0) &&
    typeof r.createdAt === "number" &&
    Number.isFinite(r.createdAt)
  );
}

function parseStore(raw: string | null): CustomDeckRecord[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return data.filter(isRecord);
  } catch {
    return [];
  }
}

export function loadCustomDecks(io: StorageIO): CustomDeckRecord[] {
  return parseStore(io.get(CUSTOM_DECKS_STORAGE_KEY));
}

export function saveCustomDecks(io: StorageIO, decks: CustomDeckRecord[]): void {
  io.set(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify(decks));
}

export function getCustomDeck(
  io: StorageIO,
  deckId: string
): CustomDeckRecord | undefined {
  return loadCustomDecks(io).find((d) => d.id === deckId);
}

export function listCustomDeckMetas(io: StorageIO): DeckMeta[] {
  return loadCustomDecks(io).map((d) => ({
    id: d.id,
    name: d.name,
    totalCount: d.wordIds.length,
    isBuiltinOffline: false,
    description: "从文本导入的自定义词单",
  }));
}

export function createCustomDeckId(now: number): string {
  const cryptoObj =
    typeof globalThis !== "undefined"
      ? (globalThis as { crypto?: Crypto }).crypto
      : undefined;
  const suffix = cryptoObj?.randomUUID
    ? cryptoObj.randomUUID().replace(/-/g, "").slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
  return `custom_${now.toString(36)}_${suffix}`;
}

export function upsertCustomDeck(
  io: StorageIO,
  record: CustomDeckRecord
): CustomDeckRecord {
  const decks = loadCustomDecks(io);
  const idx = decks.findIndex((d) => d.id === record.id);
  if (idx >= 0) {
    decks[idx] = record;
  } else {
    decks.unshift(record);
  }
  saveCustomDecks(io, decks);
  return record;
}

export function removeCustomDeck(io: StorageIO, deckId: string): boolean {
  const decks = loadCustomDecks(io);
  const next = decks.filter((d) => d.id !== deckId);
  if (next.length === decks.length) return false;
  saveCustomDecks(io, next);
  return true;
}