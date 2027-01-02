export function isH5Runtime(): boolean {
  // #ifdef H5
  return true;
  // #endif
  try {
    return typeof window !== "undefined" && typeof document !== "undefined";
  } catch {
    return false;
  }
}