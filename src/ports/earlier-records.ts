// The records the 3.4 line kept in the renderer's storage, read by the names that line gave them.
// The port has no member that writes.
import type { EarlierRecordsPort } from "@deck-shelves/core";

// Every key of that line starts this way; anything else is not its record.
const EARLIER_KEY = /^(ds[-_]|deck-shelves-)/;

export function earlierRecordsPort(
  storage: Pick<Storage, "getItem"> = localStorage,
): EarlierRecordsPort {
  return {
    read: async (name) => (EARLIER_KEY.test(name) ? (storage.getItem(name) ?? undefined) : undefined),
  };
}
