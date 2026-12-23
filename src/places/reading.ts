// A value the places read now and hear change, drawn again on each change.
import type { Reading } from "@deck-shelves/core/presentation";
import { useSyncExternalStore } from "react";

export function useReading<T>(reading: Reading<T>): T {
  return useSyncExternalStore(reading.subscribe, reading.current, reading.current);
}
