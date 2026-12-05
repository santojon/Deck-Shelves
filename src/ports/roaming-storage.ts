// Texts in the storage the client keeps per account and carries to the account's other devices.
import type { RoamingStoragePort } from "@deck-shelves/core";
import { textOf } from "../client/values";
import { methodOf } from "./shape";

/** The port, or none on a client without that storage. */
export function roamingStoragePort(store: unknown): RoamingStoragePort | undefined {
  const get = methodOf(store, "GetString");
  const set = methodOf(store, "SetString");
  if (!get || !set) return undefined;
  return {
    read: async (key) => textOf(await get(key)),
    write: async (key, value) => void (await set(key, value)),
  };
}
