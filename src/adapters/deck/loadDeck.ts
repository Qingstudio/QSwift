import { isCustomDeckId } from "../../core/constants";
import {
  getCustomDeck,
  listCustomDeckMetas,
} from "../../core/importer/customDeckStore";
import type { StorageIO } from "../../core/storage";
import { createUniStorageIO } from "../storage";
import type { DeckMeta } from "../../core/types";
import type { DeckListItem, DeckPack } from "./types";

let deckStorageIo: StorageIO | null = null;

/** 与主应用共用同一 StorageIO（自定义词单键与进度一致） */
export function setDeckStorageIo(io: StorageIO): void {
  deckStorageIo = io;
}

function resolveDeckIo(io?: StorageIO): StorageIO {
  if (io) return io;
  if (!deckStorageIo) {
    deckStorageIo = createUniStorageIO();
  }
  return deckStorageIo;
}

/** 四包渐进式词库（考频分层 + 严格去重）+ 考研全量 + 100 词闪电挑战包 */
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
    id: "kaoyan_full",
    name: "考研考纲全量",
    tier: "kaoyan_full",
    description: "考研英语考纲全部词汇",
    totalCount: 5039,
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

const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  // #ifndef APP-PLUS
  // H5/小程序端：词包由 Rollup 拆成独立 chunk，按需加载
  // （通过 src/packs 包装文件引用，保证输出安全的 "./<id>.[hash].js" chunk）
  challenge_100: () => import("./packs/challenge_100"),
  cet4_core: () => import("./packs/cet4_core"),
  cet4_full: () => import("./packs/cet4_full"),
  cet6_inc: () => import("./packs/cet6_inc"),
  cet6_full: () => import("./packs/cet6_full"),
  kaoyan_full: () => import("./packs/kaoyan_full"),
  // #endif
};

// #ifdef APP-PLUS
// App 端（IIFE 单文件产物不支持 code-splitting，任何 import() 都会让构建失败）：
// 体验包（84KB）改为静态内置，冷启动断网零延迟；大包（每个 2.6~9.4MB）不再
// 静态 import 内联进 app-service.js（实测主 bundle 因此膨胀约 20MB），改为
// 运行时读取 APK 内的 static/data/pack_*.json 资源（由 vite 插件
// copy-deck-packs-to-app-output 拷进产物），首次选用时读取一次后进 packCache。
import packChallenge100 from "../../../static/data/pack_challenge_100.json";

LOADERS.challenge_100 = () => Promise.resolve({ default: packChallenge100 });

function readAppPackJson(deckId: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    // 运行时取 plus，避免对 plus 命名空间类型的编译期依赖
    const plusApi = (globalThis as unknown as { plus?: any }).plus;
    const io = plusApi?.io;
    if (!io?.resolveLocalFileSystemURL) {
      reject(new Error("PACK_READ_FAILED"));
      return;
    }
    io.resolveLocalFileSystemURL(
      `_www/static/data/pack_${deckId}.json`,
      (entry: { file: (cb: (file: unknown) => void) => void }) => {
        entry.file((file: unknown) => {
          const reader = new io.FileReader();
          reader.onloadend = (evt: { target?: { result?: unknown } }) => {
            try {
              resolve(JSON.parse(String(evt.target?.result ?? "")));
            } catch (err) {
              reject(err instanceof Error ? err : new Error(String(err)));
            }
          };
          reader.onerror = () => reject(new Error("PACK_READ_FAILED"));
          reader.readAsText(file, "utf-8");
        });
      },
      () => reject(new Error("PACK_NOT_FOUND"))
    );
  });
}

for (const appId of ["cet4_core", "cet4_full", "cet6_inc", "cet6_full", "kaoyan_full"]) {
  LOADERS[appId] = () => readAppPackJson(appId).then((raw) => ({ default: raw }));
}
// #endif

const packCache = new Map<string, DeckPack>();
/** 并发加载去重：统计面板与切换词库同时触发同一大包时只解析一次 */
const pendingLoads = new Map<string, Promise<DeckPack>>();

export function invalidateDeckPackCache(deckId?: string): void {
  if (deckId) {
    packCache.delete(deckId);
    pendingLoads.delete(deckId);
    return;
  }
  packCache.clear();
  pendingLoads.clear();
}

/** 词书选择器：自定义词单 + 四六级四包 + 考研全量 + 100 词挑战包 */
export function listDecks(io?: StorageIO): DeckListItem[] {
  const builtins = DECK_LIST.map((d) => ({ ...d }));
  const storageIo = resolveDeckIo(io);
  const custom: DeckListItem[] = listCustomDeckMetas(storageIo).map((m) => ({
    ...m,
    available: true,
  }));
  return [...custom, ...builtins];
}

export function isDeckAvailable(deckId: string, io?: StorageIO): boolean {
  if (AVAILABILITY[deckId] === true) return true;
  if (!isCustomDeckId(deckId)) return false;
  return getCustomDeck(resolveDeckIo(io), deckId) != null;
}

async function loadCustomDeckPack(deckId: string): Promise<DeckPack> {
  const record = getCustomDeck(resolveDeckIo(), deckId);
  if (!record) {
    throw new Error("DECK_NOT_AVAILABLE");
  }
  const { loadUnionVocab, buildCustomDeckPack } = await import("./vocabUnion");
  const { words } = await loadUnionVocab();
  const pack = buildCustomDeckPack(
    record.id,
    record.name,
    record.wordIds,
    words
  );
  packCache.set(deckId, pack);
  return pack;
}

export function loadDeck(deckId: string): Promise<DeckPack> {
  if (isCustomDeckId(deckId)) {
    const cached = packCache.get(deckId);
    if (cached) return Promise.resolve(cached);
    const pending = pendingLoads.get(deckId);
    if (pending) return pending;
    const task = loadCustomDeckPack(deckId).finally(() => {
      pendingLoads.delete(deckId);
    });
    pendingLoads.set(deckId, task);
    return task;
  }
  if (AVAILABILITY[deckId] !== true) {
    return Promise.reject(new Error("DECK_NOT_AVAILABLE"));
  }
  const cached = packCache.get(deckId);
  if (cached) {
    return Promise.resolve(cached);
  }
  const pending = pendingLoads.get(deckId);
  if (pending) {
    return pending;
  }
  const loader = LOADERS[deckId];
  if (!loader) {
    return Promise.reject(new Error("DECK_UNKNOWN"));
  }
  const task = Promise.resolve()
    .then(() => loader())
    .then((mod) => {
      const raw = mod.default ?? mod;
      const pack = raw as DeckPack;
      packCache.set(deckId, pack);
      return pack;
    })
    .finally(() => {
      pendingLoads.delete(deckId);
    });
  pendingLoads.set(deckId, task);
  return task;
}

export function getDeckMeta(deckId: string, io?: StorageIO): DeckMeta | undefined {
  return listDecks(io).find((d) => d.id === deckId);
}
