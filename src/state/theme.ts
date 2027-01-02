import { ref } from "vue";
import { getStorageIO } from "./appStorage";

export const UI_THEME_KEY = "vocab.ui.theme";
export type ThemeMode = "light" | "dark";

export const themeMode = ref<ThemeMode>("light");
let loaded = false;

export function initTheme(): ThemeMode {
  if (!loaded) {
    const raw = getStorageIO().get(UI_THEME_KEY);
    themeMode.value = raw === "dark" ? "dark" : "light";
    loaded = true;
  }
  return themeMode.value;
}

export function setThemeMode(mode: ThemeMode): void {
  themeMode.value = mode;
  loaded = true;
  getStorageIO().set(UI_THEME_KEY, mode);
}

export function toggleThemeMode(): ThemeMode {
  const next: ThemeMode = themeMode.value === "dark" ? "light" : "dark";
  setThemeMode(next);
  return next;
}
