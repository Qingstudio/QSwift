import { computed } from "vue";
import { storageRoot } from "@/state/appStorage";
import type { WordItem } from "@/core/types";
import {
  displayIpa,
  phoneticSystemFromSettings,
  type PhoneticSystem,
} from "@/utils/pronunciation";

/** 公共设置「音标体系」：全应用音标展示与 word 发音应与此一致（验收随机口音除外） */
export function usePhoneticSystem() {
  const phoneticSystem = computed((): PhoneticSystem =>
    phoneticSystemFromSettings(storageRoot.value?.settings)
  );

  function ipaFor(word: WordItem): string {
    return displayIpa(word, phoneticSystem.value);
  }

  return { phoneticSystem, ipaFor };
}