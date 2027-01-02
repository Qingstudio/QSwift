/** 常见不规则形 -> 词元（轻量表，非穷尽 NLP） */
const IRREGULAR: Readonly<Record<string, string>> = {
  am: "be",
  is: "be",
  are: "be",
  was: "be",
  were: "be",
  been: "be",
  being: "be",
  has: "have",
  had: "have",
  having: "have",
  does: "do",
  did: "do",
  done: "do",
  doing: "do",
  went: "go",
  gone: "go",
  going: "go",
  goes: "go",
  said: "say",
  says: "say",
  saying: "say",
  made: "make",
  makes: "make",
  making: "make",
  took: "take",
  taken: "take",
  takes: "take",
  taking: "take",
  came: "come",
  comes: "come",
  coming: "come",
  gave: "give",
  given: "give",
  gives: "give",
  giving: "give",
  knew: "know",
  known: "know",
  knows: "know",
  knowing: "know",
  thought: "think",
  thinks: "think",
  thinking: "think",
  saw: "see",
  seen: "see",
  sees: "see",
  seeing: "see",
  found: "find",
  finds: "find",
  finding: "find",
  told: "tell",
  tells: "tell",
  telling: "tell",
  became: "become",
  becomes: "become",
  becoming: "become",
  left: "leave",
  leaves: "leave",
  leaving: "leave",
  felt: "feel",
  feels: "feel",
  feeling: "feel",
  brought: "bring",
  brings: "bring",
  bringing: "bring",
  began: "begin",
  begun: "begin",
  begins: "begin",
  beginning: "begin",
  wrote: "write",
  written: "write",
  writes: "write",
  writing: "write",
  ran: "run",
  runs: "run",
  running: "run",
  spoke: "speak",
  spoken: "speak",
  speaks: "speak",
  speaking: "speak",
  read: "read",
  reads: "read",
  reading: "read",
  children: "child",
  men: "man",
  women: "woman",
  mice: "mouse",
  teeth: "tooth",
  feet: "foot",
  geese: "goose",
  better: "good",
  best: "good",
  worse: "bad",
  worst: "bad",
  more: "much",
  most: "much",
  less: "little",
  least: "little",
};

function addRuleVariants(base: string, out: Set<string>): void {
  if (base.length < 3) return;
  if (base.endsWith("ies") && base.length > 4) {
    out.add(base.slice(0, -3) + "y");
  }
  if (base.endsWith("ied") && base.length > 4) {
    out.add(base.slice(0, -3) + "y");
  }
  if (base.endsWith("es") && base.length > 3) {
    out.add(base.slice(0, -2));
    out.add(base.slice(0, -1));
  }
  if (base.endsWith("s") && !base.endsWith("ss") && base.length > 3) {
    out.add(base.slice(0, -1));
  }
  if (base.endsWith("ed") && base.length > 4) {
    out.add(base.slice(0, -2));
    out.add(base.slice(0, -1));
    if (base.endsWith("ied")) {
      out.add(base.slice(0, -3) + "y");
    }
  }
  if (base.endsWith("ing") && base.length > 5) {
    const stem = base.slice(0, -3);
    out.add(stem);
    out.add(stem + "e");
    if (stem.length >= 2 && stem.at(-1) === stem.at(-2)) {
      out.add(stem.slice(0, -1));
    }
  }
  if (base.endsWith("ly") && base.length > 4) {
    out.add(base.slice(0, -2));
    out.add(base.slice(0, -2) + "e");
  }
}

/**
 * 为单个词形生成还原候选（含原词），供与词库索引匹配；多候选可降低规则误截断风险。
 */
export function lemmaCandidates(raw: string): string[] {
  const w = raw.trim().toLowerCase();
  if (!w) return [];
  const out = new Set<string>([w]);
  const irr = IRREGULAR[w];
  if (irr) out.add(irr);
  addRuleVariants(w, out);
  return [...out];
}