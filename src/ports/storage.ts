// The plugin's own records in the renderer's storage, as JSON under one prefix. No key of the 3.4
// line starts with it, and that line's reset sweeps by prefix, so neither touches the other's.
import type { StoragePort } from "@deck-shelves/core";
import { QA_FLAGS } from "../qa/flags";
import { qaStorage } from "../qa/ports";

export const PREFIX = "deckshelves:";

function rendererStorage(): Storage | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

/** The renderer's storage, which a private window or a client without it may refuse; a copy in
 *  memory on QA flags. */
export const deviceStorage = (): Storage | undefined =>
  __QA_ON__ ? qaStorage(QA_FLAGS, rendererStorage) : rendererStorage();

function parsed(text: string | null): unknown {
  if (text === null) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function storagePort(storage: Storage = localStorage): Required<StoragePort> {
  return {
    read: async (key) => parsed(storage.getItem(PREFIX + key)),
    write: async (key, value) => storage.setItem(PREFIX + key, JSON.stringify(value)),
    remove: async (key) => storage.removeItem(PREFIX + key),
    keys: async () =>
      Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? "")
        .filter((key) => key.startsWith(PREFIX))
        .map((key) => key.slice(PREFIX.length)),
  };
}
