import { ref, type Ref } from "vue";
import type { ListSource } from "@/state/activeGroup";
import type { ReportListSlice } from "@/utils/reportGroupStats";
import { defaultMnemonicOpenForReportSlice } from "@/utils/reportMnemonicDefault";

export function useListMnemonicDisplay(listSource: Ref<ListSource>) {
  const showMnemonicGlobal = ref(true);

  function resetForReportSlice(slice: ReportListSlice | undefined) {
    showMnemonicGlobal.value =
      listSource.value === "report"
        ? defaultMnemonicOpenForReportSlice(slice)
        : true;
  }

  function mnemonicShownFor(): boolean {
    return showMnemonicGlobal.value;
  }

  function toggleMnemonicGlobal() {
    showMnemonicGlobal.value = !showMnemonicGlobal.value;
  }

  return {
    showMnemonicGlobal,
    resetForReportSlice,
    mnemonicShownFor,
    toggleMnemonicGlobal,
  };
}