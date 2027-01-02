import type { StorageIO } from "@/core/storage";
import type { StorageRoot } from "@/core/types";
import { syncAfterSettlement } from "./settlement";

/** 结算页收口后触发 WebDAV 自动同步（P09） */
export function onSummaryReady(
  root: StorageRoot,
  io: StorageIO
): Promise<StorageRoot | null> {
  return syncAfterSettlement(root, io);
}