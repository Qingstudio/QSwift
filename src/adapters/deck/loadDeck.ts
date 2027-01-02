import type { DeckMeta } from "../../core/types";
import type { DeckListItem, DeckPack } from "./types";

/** 四包渐进式词库（考频分层 + 严格去重） + 100 词闪电挑战包 */
const DECK_LIST: DeckListItem[] = [
  {
    id: "cet4_core",
    name: "CET-4 核心高频",
    tier: "cet4_core",
    description: "四级考纲按 BNC/COCA 综合词频截取的高频核心词",
    totalCount: 1800,
    isBuiltinOffline: false,
    available: true,
  },
  {
    id: "cet4_full",
    name: "CET-4 考纲全量",
    tier: "cet4_full",
    description: "四级考纲全部词汇",
    totalCount: 4539,
    isBuiltinOffline: false,
    available: true,
  },
  {
    id: "cet6_inc",
    name: "CET-6 进阶增量",
    tier: "cet6_inc",
    description: "严格剔除全部四级词后的六级纯新增词汇",
    totalCount: 2117,
    isBuiltinOffline: false,
    available: true,
  },
  {
    id: "cet6_full",
    name: "CET-6 完整词库",
    tier: "cet6_full",
    description: "四级 + 六级完整考纲词库",
    totalCount: 6656,
    isBuiltinOffline: false,
    available: true,
  },
  {
    id: "challenge_100",
    name: "100词闪电挑战包",
    totalCount: 100,
    isBuiltinOffline: true,
    available: true,
  },
];

const AVAILABILITY: Record<string, boolean> = Object.fromEntries(
  DECK_LIST.map((d) => [d.id, d.available])
);

// #ifdef APP-PLUS
import packChallenge100 from "../../../static/data/pack_challenge_100.json";
import packCet4Core from "../../../static/data/pack_cet4_core.json";
import packCet4Full from "../../../static/data/pack_cet4_full.json";
import packCet6Inc from "../../../static/data/pack_cet6_inc.json";
import packCet6Full from "../../../static/data/pack_cet6_full.json";

const STATIC_PACKS: Record<string, unknown> = {
  challenge_100: packChallenge100,
  cet4_core: packCet4Core,
  cet4_full: packCet4Full,
  cet6_inc: packCet6Inc,
  cet6_full: packCet6Full,
};
// #endif

// #ifndef APP-PLUS
// Import via local src/ wrappers so uni-app/Rollup emits safe "./<id>.[hash].js" chunks.
const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  challenge_100: () => import("./packs/challenge_100"),
  cet4_core: () => import("./packs/cet4_core"),
  cet4_full: () => import("./packs/cet4_full"),
  cet6_inc: () => import("./packs/cet6_inc"),
  cet6_full: () => import("./packs/cet6_full"),
};
// #endif

const packCache = new Map<string, DeckPack>();

/** 词书选择器五项：四六级四包 + 100 词挑战包 */
export function listDecks(): DeckListItem[] {
  return DECK_LIST.map((d) => ({ ...d }));
}

export function isDeckAvailable(deckId: string): boolean {
  return AVAILABILITY[deckId] === true;
}

export async function loadDeck(deckId: string): Promise<DeckPack> {
  if (!isDeckAvailable(deckId)) {
    throw new Error("DECK_NOT_AVAILABLE");
  }
  const cached = packCache.get(deckId);
  if (cached) {
    return cached;
  }
  let raw: unknown;
  // #ifdef APP-PLUS
  raw = STATIC_PACKS[deckId];
  if (!raw) {
    throw new Error("DECK_UNKNOWN");
  }
  // #endif
  // #ifndef APP-PLUS
  const loader = LOADERS[deckId];
  if (!loader) {
    throw new Error("DECK_UNKNOWN");
  }
  const mod = await loader();
  raw = mod.default ?? mod;
  // #endif
  const pack = raw as DeckPack;
  packCache.set(deckId, pack);
  return pack;
}

export function getDeckMeta(deckId: string): DeckMeta | undefined {
  return listDecks().find((d) => d.id === deckId);
}
