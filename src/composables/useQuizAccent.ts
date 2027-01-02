import { computed, ref, watch } from "vue";
import { storageRoot } from "@/state/appStorage";
import {
  phoneticSystemFromSettings,
  type PhoneticSystem,
} from "@/utils/pronunciation";
import {
  isRandomAccentEnabled,
  resolveCardAccent,
  type AccentLock,
} from "@/utils/accentMode";

/**
 * 背词页本卡口音锁定：
 * 关闭「随机口音」时跟随全局音标体系；开启后每张卡片随机锁定美/英音，
 * 同一张卡片内重听、慢读、反馈补读都用同一个口音。
 */
export function useQuizAccent() {
  const baseAccent = computed(() =>
    phoneticSystemFromSettings(storageRoot.value?.settings)
  );
  const randomAccentEnabled = computed(() =>
    isRandomAccentEnabled(storageRoot.value?.settings)
  );
  const accentLock = ref<AccentLock | null>(null);
  const activeCardKey = ref("");
  let cardAccentSeq = 0;

  function ensureCardAccentLock(): void {
    if (!activeCardKey.value) return;
    const decision = resolveCardAccent({
      baseAccent: baseAccent.value,
      randomAccent: randomAccentEnabled.value,
      cardKey: activeCardKey.value,
      locked: accentLock.value,
    });
    accentLock.value = decision.lock;
  }

  /** 每进入一张新卡片：生成新 key，并重新锁定本卡口音 */
  function startCardAccent(wordId: string): void {
    cardAccentSeq += 1;
    activeCardKey.value = `${wordId}#${cardAccentSeq}`;
    accentLock.value = null;
    ensureCardAccentLock();
  }

  const effectiveAccent = computed<PhoneticSystem>(() => {
    if (!randomAccentEnabled.value) {
      return baseAccent.value;
    }
    if (accentLock.value && accentLock.value.cardKey === activeCardKey.value) {
      return accentLock.value.accent;
    }
    return baseAccent.value;
  });

  watch(randomAccentEnabled, (on) => {
    if (on) {
      ensureCardAccentLock();
    } else {
      accentLock.value = null;
    }
  });

  return { effectiveAccent, startCardAccent };
}
