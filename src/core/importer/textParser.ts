import { normalizeLemma } from "../storage";
import type { WordItem } from "../types";
import type { ProgressIndex } from "../progressIndex";
import { getEffectivePoolFromIndex } from "../progressIndex";
import { lemmaCandidates } from "./lemmatizer";

const URL_RE = /https?:\/\/\S+|www\.\S+/gi;
const TOKEN_RE = /[a-zA-Z]+(?:'[a-zA-Z]+)?/g;

const DEFAULT_STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "if",
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "into",
  "of",
  "on",
  "to",
  "with",
  "is",
  "am",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "it",
  "its",
  "this",
  "that",
  "these",
  "those",
  "he",
  "she",
  "they",
  "we",
  "you",
  "i",
  "me",
  "my",
  "your",
  "his",
  "her",
  "our",
  "their",
  "not",
  "no",
  "so",
  "do",
  "does",
  "did",
  "have",
  "has",
  "had",
  "can",
  "could",
  "will",
  "would",
  "shall",
  "should",
  "may",
  "might",
  "must",
]);

export interface VocabIndex {
  /** 规范化词面 / 词元 -> 内置词库 wordId */
  lookup: ReadonlyMap<string, string>;
}

export interface ParseImportedTextOptions {
  text: string;
  vocabIndex: VocabIndex;
  progressMap: ProgressIndex;
  filterStopWords?: boolean;
}

export interface ParseImportedTextResult {
  matchedWordIds: string[];
  alreadyMasteredCount: number;
  unmatchedTokens: string[];
}

/** 由内置词表构建匹配索引（同 wordId 不重复写入，靠传入顺序决定优先包） */
export function buildVocabIndex(words: Iterable<WordItem>): VocabIndex {
  const lookup = new Map<string, string>();
  for (const w of words) {
    const id = w.id;
    const forms = new Set<string>();
    forms.add(normalizeLemma(w.word));
    if (w.lemma) forms.add(normalizeLemma(w.lemma));
    for (const f of forms) {
      if (!lookup.has(f)) lookup.set(f, id);
      for (const c of lemmaCandidates(f)) {
        if (!lookup.has(c)) lookup.set(c, id);
      }
    }
  }
  return { lookup };
}

function stripUrls(text: string): string {
  return text.replace(URL_RE, " ");
}

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const cleaned = stripUrls(text);
  let m: RegExpExecArray | null;
  const re = new RegExp(TOKEN_RE.source, TOKEN_RE.flags);
  while ((m = re.exec(cleaned)) !== null) {
    const t = m[0];
    if (/^\d+$/.test(t)) continue;
    tokens.push(t);
  }
  return tokens;
}

function resolveWordId(token: string, vocabIndex: VocabIndex): string | null {
  const norm = normalizeLemma(token);
  const candidates = lemmaCandidates(norm);
  for (const c of candidates) {
    const id = vocabIndex.lookup.get(c);
    if (id) return id;
  }
  return null;
}

export function parseImportedText(
  opts: ParseImportedTextOptions
): ParseImportedTextResult {
  const filterStop = opts.filterStopWords !== false;
  const tokens = tokenize(opts.text);
  const matchedWordIds: string[] = [];
  const seenIds = new Set<string>();
  const unmatchedTokens: string[] = [];
  const seenUnmatched = new Set<string>();
  let alreadyMasteredCount = 0;

  for (const token of tokens) {
    const norm = normalizeLemma(token);
    if (filterStop && DEFAULT_STOP_WORDS.has(norm)) continue;
    const wordId = resolveWordId(token, opts.vocabIndex);
    if (wordId) {
      if (!seenIds.has(wordId)) {
        seenIds.add(wordId);
        matchedWordIds.push(wordId);
        if (getEffectivePoolFromIndex(opts.progressMap, wordId) === 1) {
          alreadyMasteredCount += 1;
        }
      }
    } else if (!seenUnmatched.has(norm)) {
      seenUnmatched.add(norm);
      unmatchedTokens.push(norm);
    }
  }

  return { matchedWordIds, alreadyMasteredCount, unmatchedTokens };
}

/** 创建词单时可选跳过 Pool 1（已掌握）词条 */
export function wordIdsForCustomDeck(
  matchedWordIds: string[],
  progressMap: ProgressIndex,
  skipMastered: boolean
): string[] {
  if (!skipMastered) return [...matchedWordIds];
  return matchedWordIds.filter(
    (id) => getEffectivePoolFromIndex(progressMap, id) !== 1
  );
}