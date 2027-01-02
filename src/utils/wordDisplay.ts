import type { WordItem } from "@/core/types";

export function calcFontSize(len: number, basePx: number): string {
  if (len >= 13) {
    return `${Math.round(basePx * 0.78)}px`;
  }
  if (len >= 11) {
    return `${Math.round(basePx * 0.86)}px`;
  }
  return `${basePx}px`;
}

export function shouldShowSyllableBreakdown(item: Pick<WordItem, "syllables">): boolean {
  return item.syllables.length > 1;
}

export function formatSyllablesHtml(item: Pick<WordItem, "syllables" | "stressIndex">): string {
  return item.syllables
    .map((s, idx) =>
      idx === item.stressIndex ? `<span class="syl-stress">${s}</span>` : s
    )
    .join('<span class="syl-dot">·</span>');
}

const POS_PREFIX_RE =
  /^((?:(?:vt|vi|adj|adv|prep|conj|pron|num|art|int|aux|abbr|pl|n|v)\.)(?:\s*[/&]\s*(?:(?:vt|vi|adj|adv|prep|conj|pron|num|art|int|aux|abbr|pl|n|v)\.))*)\s*/i;

export function splitPosAndMeaning(raw: string): { pos: string; meaning: string } {
  const text = raw.trim();
  const match = text.match(POS_PREFIX_RE);
  if (!match) {
    return { pos: "", meaning: text };
  }
  const rest = text.slice(match[0].length).trim();
  if (!rest) {
    return { pos: "", meaning: text };
  }
  return { pos: match[1].trim(), meaning: rest };
}