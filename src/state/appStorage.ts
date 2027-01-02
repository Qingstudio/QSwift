import { ref } from "vue";
import {
  bootstrapStorageRoot,
  createUniStorageIO,
  persistStorageRoot,
} from "@/adapters/storage";
import { migratePhoneticSystemSettings } from "@/adapters/storage/migratePhoneticSystem";
import type { StorageRoot } from "@/core/types";

const io = createUniStorageIO();

export const storageRoot = ref<StorageRoot | null>(null);
let bootstrapped = false;

export function initAppStorage(): StorageRoot {
  if (!bootstrapped || storageRoot.value == null) {
    const root = bootstrapStorageRoot(io);
    storageRoot.value = root;
    bootstrapped = true;
    return root;
  }
  return storageRoot.value;
}

export function saveAppStorageRoot(root: StorageRoot): void {
  const { root: migrated } = migratePhoneticSystemSettings(root);
  persistStorageRoot(io, migrated);
  storageRoot.value = migrated;
}

export function getStorageIO() {
  return io;
}