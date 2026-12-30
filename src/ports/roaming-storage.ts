// Texts in the storage the client keeps per account and carries to the account's other devices.
import type { RoamingStoragePort } from "@deck-shelves/core";
import type { RoamingStorage } from "@open-gaming-tools/steam";
import { textOf } from "../client/values";
import { memberOf, methodOf } from "./shape";

type Get = (key: string) => unknown;

// The whole of what the client says to refuse a key it holds nothing under.
const MISSING = /^\s*not found\.?\s*$/i;

const saidOf = (error: unknown) => String(memberOf(error, "message") ?? error);

async function isMissing(get: Get, key: string): Promise<boolean> {
  try {
    await get(key);
    return false;
  } catch (error) {
    return MISSING.test(saidOf(error));
  }
}

// The reader answers nothing for a key the client holds nothing under, as for a read that failed
// or an answer that is not text. Only the first is an empty key: the others reject, for the core
// to take nothing of the account as known.
async function readOf(reader: RoamingStorage, get: Get, key: string): Promise<string | undefined> {
  const text = await reader.read(key);
  if (text !== undefined) return textOf(text);
  if (await isMissing(get, key)) return undefined;
  throw new Error("the account's storage was not read");
}

/** The port, or none on a client without that storage. `store` is the client's own, which alone
 *  writes, removes and says why a read gave nothing. */
export function roamingStoragePort(
  reader: RoamingStorage,
  store: unknown,
): RoamingStoragePort | undefined {
  const get = methodOf(store, "GetString");
  const set = methodOf(store, "SetString");
  if (!reader.report().read || !get || !set) return undefined;
  const remove = methodOf(store, "DeleteKey");
  return {
    read: (key) => readOf(reader, get, key),
    write: async (key, value) => void (await set(key, value)),
    ...(remove ? { remove: async (key: string) => void (await remove(key)) } : {}),
  };
}
