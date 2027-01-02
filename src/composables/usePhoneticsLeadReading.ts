import { ref } from "vue";
import { stop, playPhoneticsAudio } from "@/adapters/audio";
import {
  PHONEME_GROUPS,
  PHONEMES_48,
  type PhonemeItem,
} from "@/data/phonicsData";
import type { PhoneticsReadContent } from "@/utils/phoneticsUi";
import type { PronunciationAccent } from "@/utils/pronunciation";
import { phonemeTtsText } from "@/utils/phoneticsUi";

const PLAYBACK_RATE = 0.95;

export type PhLeadPhase = "" | "listen" | "pause" | "example";

export function flatPhonemeList(): PhonemeItem[] {
  return [...PHONEMES_48];
}

export function groupForPhonemeId(id: string): string | null {
  const item = PHONEMES_48.find((p) => p.id === id);
  if (!item) return null;
  const g = PHONEME_GROUPS.find((grp) => grp.id === item.groupId);
  return g?.title ?? null;
}

export { phonemeCellId } from "@/utils/phoneticsUi";

export function usePhoneticsLeadReading() {
  const leadReading = ref(false);
  const leadPhase = ref<PhLeadPhase>("");
  const leadGen = ref(0);
  const highlightExIdx = ref<number | null>(null);
  const timerIds: ReturnType<typeof setTimeout>[] = [];

  function clearTimers() {
    timerIds.forEach((t) => clearTimeout(t));
    timerIds.length = 0;
  }

  function haltPlayback() {
    leadGen.value += 1;
    clearTimers();
    stop();
    leadPhase.value = "";
    highlightExIdx.value = null;
  }

  function stopLeadReading() {
    leadReading.value = false;
    haltPlayback();
  }

  function pauseLeadReading() {
    leadReading.value = false;
    haltPlayback();
  }

  function sleep(ms: number, gen: number): Promise<void> {
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        if (gen === leadGen.value) resolve();
      }, ms);
      timerIds.push(t);
    });
  }

  async function playText(
    text: string,
    kind: "prompt" | "word",
    accent: PronunciationAccent,
    gen: number
  ): Promise<boolean> {
    if (gen !== leadGen.value || !leadReading.value) return false;
    try {
      await playPhoneticsAudio(kind, text, {
        accent,
        rate: PLAYBACK_RATE,
      });
    } catch (e) {
      console.warn("[phonetics] play failed", e);
    }
    return gen === leadGen.value && leadReading.value;
  }

  async function runPhonemeCycle(
    item: PhonemeItem,
    accent: PronunciationAccent,
    playRepeat: number,
    pauseMs: number,
    readContent: PhoneticsReadContent,
    gen: number,
    onBetweenPhonemes: () => void
  ): Promise<boolean> {
    const stale = () => gen !== leadGen.value || !leadReading.value;

    for (let pass = 1; pass <= playRepeat; pass++) {
      if (stale()) return false;
      leadPhase.value = "listen";
      const ok = await playText(phonemeTtsText(item), "prompt", accent, gen);
      if (!ok || stale()) return false;
      if (pass < playRepeat) {
        leadPhase.value = "pause";
        await sleep(pauseMs, gen);
        if (stale()) return false;
      }
    }

    if (readContent === "with_examples") {
      if (stale()) return false;
      leadPhase.value = "example";
      highlightExIdx.value = 0;
      const ok = await playText(item.example.word, "word", accent, gen);
      highlightExIdx.value = null;
      if (!ok || stale()) return false;
    }

    leadPhase.value = "pause";
    onBetweenPhonemes();
    await sleep(pauseMs, gen);
    leadPhase.value = "";
    return !stale();
  }

  type AdvanceContext = {
    accent: PronunciationAccent;
    playRepeat: 1 | 2 | 3;
    pauseMs: number;
    readContent: PhoneticsReadContent;
    onSelectId: (item: PhonemeItem, groupTitle: string) => void;
    onScrollToId: (id: string) => void;
  };

  function startLeadFromId(id: string, ctx: AdvanceContext) {
    const list = flatPhonemeList();
    if (list.length === 0) {
      stopLeadReading();
      return;
    }
    let idx = list.findIndex((p) => p.id === id);
    if (idx < 0) idx = 0;

    leadGen.value += 1;
    const gen = leadGen.value;
    leadReading.value = true;

    const runFrom = async (startIdx: number) => {
      for (let i = startIdx; i < list.length; i++) {
        if (gen !== leadGen.value || !leadReading.value) return;
        const item = list[i]!;
        const grp = groupForPhonemeId(item.id);
        if (grp) {
          ctx.onSelectId(item, grp);
          ctx.onScrollToId(item.id);
        }
        const more = await runPhonemeCycle(
          item,
          ctx.accent,
          ctx.playRepeat,
          ctx.pauseMs,
          ctx.readContent,
          gen,
          () => {}
        );
        if (!more) return;
      }
      stopLeadReading();
    };

    void runFrom(idx);
  }

  return {
    leadReading,
    leadPhase,
    highlightExIdx,
    haltPlayback,
    stopLeadReading,
    pauseLeadReading,
    startLeadFromId,
    clearTimers,
  };
}