import { describe, expect, it } from "vitest";
import { loadDeck } from "../../src/adapters/deck/loadDeck";
import { splitPosAndMeaning } from "../../src/utils/wordDisplay";
import type { DeckPack } from "../../src/adapters/deck/types";

function glossHead(meaning: string): string {
  return splitPosAndMeaning(meaning).meaning;
}

function sharesGlossSubstring(a: string, b: string): boolean {
  const clean = (s: string) => s.replace(/[（）()\s,，;；、]/g, "");
  const x = clean(a);
  const y = clean(b);
  if (!x || !y) return false;
  return x.includes(y) || y.includes(x);
}

function firstGlossOf(meaning: string): string {
  return glossHead(meaning).split("；")[0].trim();
}

const PLACEHOLDER = /释义待补|待补全/;

describe("四六级四包数据质量", () => {
  it("正解、干扰项与助记无占位符", async () => {
    for (const deckId of ["cet4_core", "cet4_full", "cet6_inc", "cet6_full"]) {
      const pack = await loadDeck(deckId);
      for (const w of pack.words) {
        expect(w.meaning, w.word).not.toMatch(PLACEHOLDER);
        expect(w.mnemonic, w.word).not.toMatch(PLACEHOLDER);
        for (const d of w.distractors) expect(d, `${w.word}: ${d}`).not.toMatch(PLACEHOLDER);
        for (const g of w.examMeaning?.glosses ?? []) {
          expect(g, `${w.word}: ${g}`).not.toMatch(PLACEHOLDER);
        }
      }
    }
  });
  it("四包成员关系：cet4_core ⊂ cet4_full，cet6_inc ∩ cet4_full = ∅，均在 cet6_full 内", async () => {
    const [core, full, inc, cet6Full] = await Promise.all([
      loadDeck("cet4_core"),
      loadDeck("cet4_full"),
      loadDeck("cet6_inc"),
      loadDeck("cet6_full"),
    ]);

    const ids = (p: DeckPack) => new Set(p.words.map((w) => w.word));
    const coreIds = ids(core);
    const fullIds = ids(full);
    const incIds = ids(inc);
    const allIds = ids(cet6Full);

    expect(coreIds.size).toBe(1800);
    expect(fullIds.size).toBe(4539);
    expect(incIds.size).toBe(2117);
    expect(allIds.size).toBe(6656);

    for (const id of coreIds) expect(fullIds.has(id)).toBe(true);
    for (const id of fullIds) expect(incIds.has(id)).toBe(false);
    for (const id of fullIds) expect(allIds.has(id)).toBe(true);
    for (const id of incIds) expect(allIds.has(id)).toBe(true);
  });

  it("双 IPA 覆盖率 100%，词性与完整释义结构齐全", async () => {
    for (const deckId of ["cet4_core", "cet4_full", "cet6_inc", "cet6_full"]) {
      const pack = await loadDeck(deckId);
      for (const w of pack.words) {
        expect(w.ipaUs, `${w.word} ipaUs`).toMatch(/^\/.+\/$/);
        expect(w.ipaUk, `${w.word} ipaUk`).toMatch(/^\/.+\/$/);
        expect(w.examMeaning?.text, `${w.word} examMeaning`).toBeTruthy();
        expect(w.examMeaning?.glosses.length).toBeGreaterThan(0);
        expect(w.fullMeanings?.length, `${w.word} fullMeanings`).toBeGreaterThan(0);
        expect(w.lemma ?? w.word, `${w.word} id==lemma`).toBe(w.id);
        for (const grp of w.fullMeanings ?? []) {
          expect(grp.pos).toMatch(/\.$/);
          expect(grp.glosses.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("干扰项：3 个互异、与考点同词性、不等于正解且无 2 字释义重叠", async () => {
    const pack = await loadDeck("cet6_full");
    for (const w of pack.words) {
      expect(w.distractors, w.word).toHaveLength(3);
      expect(new Set(w.distractors).size, w.word).toBe(3);
      const pos = w.examMeaning!.pos;
      const head = glossHead(w.meaning);
      for (const d of w.distractors) {
        const parsed = splitPosAndMeaning(d);
        expect(parsed.pos, `${w.word}: ${d} vs ${pos}`).toBe(pos);
        expect(d.startsWith(`${pos} `), `${w.word}: ${d} vs ${pos}`).toBe(true);
        expect(d).not.toBe(w.meaning);
        expect(d).not.toMatch(/\.\.\.|…/);
        const candHead = parsed.meaning;
        expect(candHead.length, `${w.word}: ${d}`).toBeGreaterThanOrEqual(2);
        expect(sharesGlossSubstring(head, candHead), `${w.word} vs ${d}`).toBe(false);
      }
    }
  });

  it("形近词干扰：adapt/adopt 互相作为辨析项", async () => {
    const pack = await loadDeck("cet6_full");
    const adapt = pack.words.find((w) => w.word === "adapt")!;
    const adopt = pack.words.find((w) => w.word === "adopt")!;
    expect(adapt).toBeDefined();
    expect(adopt).toBeDefined();
    expect(adapt.distractors.some((d) => d.includes(firstGlossOf(adopt.examMeaning!.text)))).toBe(true);
    expect(adopt.distractors.some((d) => d.includes(firstGlossOf(adapt.examMeaning!.text)))).toBe(true);
  });

  it("熟词僻义标记与词根同源索引", async () => {
    const pack = await loadDeck("cet6_full");
    const address = pack.words.find((w) => w.word === "address")!;
    expect(address.examMeaning?.isRareSense).toBe(true);
    expect(address.examMeaning?.rareSense).toContain("解决");
    expect(address.examMeaning?.commonMeaning).toContain("地址");

    const subject = pack.words.find((w) => w.word === "subject")!;
    expect(subject.examMeaning?.text).toContain("使遭受");

    const prospect = pack.words.find((w) => w.word === "prospect")!;
    expect(prospect.rootId).toBe("spect");
    expect(prospect.morphemeHint).toContain("spect");
    expect(prospect.morphemeHint).toContain("前景");
    expect((prospect.etymologyNote ?? "").length).toBeLessThanOrEqual(50);

    const spect = pack.roots?.spect;
    expect(spect).toBeDefined();
    expect(spect!.words.length).toBeGreaterThanOrEqual(2);
    expect(spect!.words).toContain("prospect");
    expect(spect!.meaning).toBe("看");

    const wordIds = new Set(pack.words.map((w) => w.id));
    for (const [rootId, entry] of Object.entries(pack.roots ?? {})) {
      expect(entry.root).toBe(rootId);
      expect(entry.words.length, rootId).toBeGreaterThanOrEqual(2);
      for (const id of entry.words) expect(wordIds.has(id), `${rootId}:${id}`).toBe(true);
    }

    for (const w of pack.words) {
      if (w.etymologyNote) expect(Array.from(w.etymologyNote).length, w.word).toBeLessThanOrEqual(50);
      if (w.rootId && w.rootId in (pack.roots ?? {})) {
        expect(pack.roots![w.rootId].words).toContain(w.id);
      }
    }
  });
});
