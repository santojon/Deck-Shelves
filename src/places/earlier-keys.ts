// The records the 3.4 line kept in the renderer's storage that this line neither reads nor
// migrates and that line rebuilds on its own, for the caches section to measure and clear. A
// record this line stops reading or migrating joins the list in the same change.
export const EARLIER_KEYS = [
  "ds-boot-outcomes-v1",
  "deck-shelves-settings-cache-v3",
  "deck-shelves-last-save-ok",
  "ds-images-v1",
  "ds-store-cache-v1",
  "ds-store-cache-v3",
  "ds-wishlist-cache-v1",
  "ds-price-cache-v1",
  "ds-metadata-cache-v1",
  "ds-name-appid-v1",
  "ds-game-name-cache-v1",
  "ds-smart-shelf-cache-v1",
  "ds-catalog-meta-cache-v1",
  "ds-screenshot-cache-v1",
  "ds-achievements-v1",
  "deck-shelves-dev-cache-v1",
  "ds-cardsize",
] as const;

/** The 3.4 line kept the store's descriptions under the renderer's language, so the name of the
 *  one on this device follows the same language. */
export function descriptionsKey(language: string | undefined): string {
  const tag = (language ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  return `ds_app_descriptions_v1_${tag || "en"}`;
}

/** The 3.4 line kept a cache per shelf, its name starting with the shelf's id. */
export const shelfStem = (id: string) => `ds-shelf-cache-${id}-`;

function shelfKeys(storage: Storage | undefined, shelves: readonly string[]): string[] {
  if (!storage || shelves.length === 0) return [];
  const stems = shelves.map(shelfStem);
  const names = Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? "");
  return names.filter((name) => stems.some((stem) => name.startsWith(stem)));
}

export const earlierKeys = (
  storage: Storage | undefined,
  shelves: readonly string[],
  language: string | undefined,
): readonly string[] => [...EARLIER_KEYS, descriptionsKey(language), ...shelfKeys(storage, shelves)];
