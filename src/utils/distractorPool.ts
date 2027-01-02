import type { WordItem } from "@/core/types";
import { splitPosAndMeaning } from "./wordDisplay";

/** 词性 -> 词书内全部同词性释义（保留词性前缀原文，可直接作选项） */
export function buildPosDistractorIndex(
  words: readonly Pick<WordItem, "meaning">[]
): Map<string, string[]> {
  const byPos = new Map<string, Set<string>>();
  for (const w of words) {
    const { pos } = splitPosAndMeaning(w.meaning);
    if (!pos) continue;
    let set = byPos.get(pos);
    if (!set) {
      set = new Set();
      byPos.set(pos, set);
    }
    set.add(w.meaning.trim());
  }
  const out = new Map<string, string[]>();
  for (const [pos, set] of byPos) {
    out.set(pos, [...set]);
  }
  return out;
}

export interface PickDistractorsParams {
  word: Pick<WordItem, "meaning" | "distractors">;
  posIndex: Map<string, string[]>;
  /** 单槽替换概率（每题最多替换 1 个烘焙干扰项），0 = 完全沿用烘焙组合 */
  replaceProbability?: number;
  rng?: () => number;
}

/**
 * 运行时动态化干扰项：默认保留烘焙的高混淆干扰项，但按概率把其中 1 个
 * 替换为词书内随机同词性释义。选项组合每题都在变，防止用户背熟固定组合；
 * 干扰项与正解词性前缀一致的约束不变（SPEC §5.2）。
 * posIndex 未就绪或同词性候选不足时，回退为烘焙组合。
 */
export function pickDistractors(
  params: PickDistractorsParams
): [string, string, string] {
  const { word, posIndex } = params;
  const rng = params.rng ?? Math.random;
  const replaceProbability = params.replaceProbability ?? 0.8;
  const baked = [...word.distractors];
  const { pos } = splitPosAndMeaning(word.meaning);
  const pool = pos ? posIndex.get(pos) : undefined;
  if (!pool || pool.length === 0 || rng() >= replaceProbability) {
    return normalizeTriple(baked);
  }
  const used = new Set([word.meaning.trim(), ...baked.map((m) => m.trim())]);
  const candidates = pool.filter((m) => !used.has(m));
  if (candidates.length === 0) {
    return normalizeTriple(baked);
  }
  const slot = Math.floor(rng() * baked.length);
  baked[slot] = candidates[Math.floor(rng() * candidates.length)];
  return normalizeTriple(baked);
}

function normalizeTriple(list: string[]): [string, string, string] {
  return [list[0] ?? "", list[1] ?? "", list[2] ?? ""];
}
