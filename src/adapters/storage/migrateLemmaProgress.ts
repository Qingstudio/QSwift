import legacyWordIds from "@/data/legacyWordIds.json";
import {
  migrateProgressToLemmaKeys,
  normalizeLemma,
} from "@/core/storage";
import type { StorageRoot } from "@/core/types";

const LEGACY_DECK_ALIAS: Record<string, string> = {
  cet6_core: "cet6_inc",
};

/**
 * 第二阶段词库迁移：
 * 1) 旧词包 wordId（c4_0001 等）→ 规范化词目（lemma），保证四包切换进度全局继承；
 * 2) 旧 deckId cet6_core → cet6_inc。
 */
export function migrateLemmaProgress(root: StorageRoot): {
  root: StorageRoot;
  changed: boolean;
} {
  let next = root;
  let changed = false;

  const mappedDeck = LEGACY_DECK_ALIAS[next.settings.deckId];
  if (mappedDeck) {
    next = {
      ...next,
      settings: { ...next.settings, deckId: mappedDeck },
      settingsUpdatedAt: Math.max(next.settingsUpdatedAt, next.progressUpdatedAt),
    };
    changed = true;
  }

  const { root: rekeyed, changed: progressChanged } = migrateProgressToLemmaKeys(
    next,
    legacyWordIds as Record<string, string>
  );
  if (progressChanged) {
    next = rekeyed;
    changed = true;
  }
  return { root: next, changed };
}

/** 测试/工具：外部只给 words 时也能把旧 ID 归一化 */
export function lemmaKeyOf(word: string): string {
  return normalizeLemma(word);
}
