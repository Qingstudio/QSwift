import type { WordItem } from "@/core/types";
import { buildVocabIndex, type VocabIndex } from "@/core/importer/textParser";
import { loadDeck } from "./loadDeck";

/** 合并内置词书时的优先级：靠前包的词条数据优先保留 */
const UNION_DECK_ORDER = [
  "cet6_full",
  "kaoyan_full",
  "cet4_full",
  "cet4_core",
  "cet6_inc",
  "challenge_100",
] as const;

let unionWordsCache: WordItem[] | null = null;
let unionIndexCache: VocabIndex | null = null;
let unionLoad: Promise<{ words: WordItem[]; index: VocabIndex }> | null = null;

export async function loadUnionVocab(): Promise<{
  words: WordItem[];
  index: VocabIndex;
}> {
  if (unionWordsCache && unionIndexCache) {
    return { words: unionWordsCache, index: unionIndexCache };
  }
  if (unionLoad) {
    return unionLoad;
  }
  unionLoad = (async () => {
    const byId = new Map<string, WordItem>();
    for (const deckId of UNION_DECK_ORDER) {
      try {
        const pack = await loadDeck(deckId);
        for (const w of pack.words) {
          if (!byId.has(w.id)) byId.set(w.id, w);
        }
      } catch {
        /* 单包失败不阻断导入 */
      }
    }
    const words = [...byId.values()];
    const index = buildVocabIndex(words);
    unionWordsCache = words;
    unionIndexCache = index;
    return { words, index };
  })();
  try {
    return await unionLoad;
  } finally {
    unionLoad = null;
  }
}

/** 测试或热更新词包后清空并置缓存 */
export function clearUnionVocabCache(): void {
  unionWordsCache = null;
  unionIndexCache = null;
  unionLoad = null;
}

export function buildCustomDeckPack(
  deckId: string,
  name: string,
  wordIds: string[],
  unionWords: WordItem[]
): import("./types").DeckPack {
  const lookup = new Map(unionWords.map((w) => [w.id, w]));
  const words: WordItem[] = [];
  for (const id of wordIds) {
    const src = lookup.get(id);
    if (src) {
      words.push({ ...src, deckId });
    }
  }
  return {
    meta: {
      id: deckId,
      name,
      totalCount: words.length,
      isBuiltinOffline: false,
      description: "从文本导入的自定义词单",
    },
    words,
  };
}