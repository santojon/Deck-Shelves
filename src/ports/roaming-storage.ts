// Texts in the storage the client keeps per account and carries to the account's other devices.
import type { RoamingStoragePort } from "@deck-shelves/core";
import type { RoamingStorage } from "@open-gaming-tools/steam";
import { textOf } from "../client/values";
import { methodOf } from "./shape";

// The reader answers nothing when the client refused or answered something that is not text: a
// failed read is never taken for an empty one. A key the client holds nothing under is empty text.
async function readOf(reader: RoamingStorage, key: string): Promise<string | undefined> {
  const text = await reader.read(key);
  if (text === undefined) throw new Error("the account's storage was not read");
  return textOf(text);
}

/** The port, or none on a client without that storage. `store` is the client's own, which alone
 *  writes. */
export function roamingStoragePort(
  reader: RoamingStorage,
  store: unknown,
): RoamingStoragePort | undefined {
  const set = methodOf(store, "SetString");
  if (!reader.report().read || !set) return undefined;
  return {
    read: (key) => readOf(reader, key),
    write: async (key, value) => void (await set(key, value)),
  };
}
