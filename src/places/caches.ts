// The Advanced tab's cache groups whose records are the edition's: the last update check's, and
// what the earlier release kept in the renderer under these keys and in its box of art, unread here
// until the user clears it. The earlier release's other records come last.
import type { ScreensOptions } from "@deck-shelves/core/presentation";
import { tried } from "../client/values";
import { PREFIX } from "../ports/storage";
import { earlierImages } from "./earlier-images";
import { earlierKeys } from "./earlier-keys";
import { KEPT_KEYS } from "../updates/check";

type Caches = NonNullable<ScreensOptions["caches"]>;
type Group = NonNullable<Caches[keyof Caches]>;

interface Earlier {
  /** The ids of the shelves the settings list now. */
  readonly shelves?: () => readonly string[];
  readonly language?: string;
  /** What holds the renderer's cache storage. */
  readonly scope?: object;
}

function groupOf(storage: Storage | undefined, names: () => readonly string[]): Group {
  const sizeOf = (key: string) => tried(() => storage?.getItem(key))?.length ?? 0;
  return {
    size: () => names().reduce((total, key) => total + sizeOf(key), 0),
    clear() {
      for (const key of names()) tried(() => storage?.removeItem(key));
    },
  };
}

const fixed = (storage: Storage | undefined, keys: readonly string[]) => groupOf(storage, () => keys);

function earlierGroup(storage: Storage | undefined, earlier: Earlier): Group {
  const language = earlier.language ?? globalThis.navigator?.language;
  const records = groupOf(storage, () => tried(() => earlierKeys(storage, earlier.shelves?.() ?? [], language)) ?? []);
  const images = earlierImages(earlier.scope);
  return {
    size: async () => (await records.size()) + (await images.size()),
    async clear() {
      await records.clear();
      await images.clear();
    },
  };
}

/** The ids the settings document gives its shelves. */
export function shelfIds(settings: Readonly<Record<string, unknown>> | undefined): string[] {
  const shelves = settings?.shelves;
  if (!Array.isArray(shelves)) return [];
  return shelves.map((shelf) => (shelf as { id?: unknown } | null)?.id).filter((id) => typeof id === "string");
}

export const cacheGroups = (storage: Storage | undefined, earlier: Earlier = {}): Caches => ({
  update: fixed(storage, [
    ...KEPT_KEYS.map((key) => PREFIX + key),
    "ds-update-check-v1",
    "ds-update-check-v1-beta",
  ]),
  tabs: fixed(storage, ["ds-tabs-cache-v1"]),
  theme_discovery: fixed(storage, ["ds_class_map", "ds_qam_panel_classes"]),
  adaptive_timeout: fixed(storage, ["ds-adaptive-timeout-v1"]),
  earlier: earlierGroup(storage, earlier),
});
