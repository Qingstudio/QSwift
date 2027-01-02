import type { DeckMeta, RootIndex, VocabPack, WordItem } from "../../core/types";

export interface DeckListItem extends DeckMeta {
  /** false = 占位词书，未提供 pack JSON */
  available: boolean;
}

export interface DeckPack extends VocabPack {
  meta: DeckMeta;
  roots?: RootIndex;
  words: WordItem[];
}