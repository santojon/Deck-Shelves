// The launcher a shortcut came from, where a launcher plugin keeps its games in collections of the
// client. Only the fixed prefix of those collections' names is read, never a translated name.
import type { LibraryList } from "@deck-shelves/core";

const PREFIX = /^\[Unifideck\]\s+(.+)/i;
// The one store whose games play from the cloud instead of installing.
const STREAMED = "microsoft";

export interface Launchers {
  /** Every label a shortcut sits under, so two copies of a game from two stores stay apart. */
  of(appId: number): string | undefined;
  streamed(appId: number): boolean;
}

// Each app of a launcher's collection, with the collection's label.
function labelled(collection: LibraryList): (readonly [number, string])[] {
  const label = PREFIX.exec(collection.name)?.[1]?.trim().toLowerCase();
  return label === undefined ? [] : collection.appIds.map((appId) => [appId, label] as const);
}

export function launchersOf(collections: readonly LibraryList[]): Launchers {
  const labels = new Map<number, string[]>();
  for (const [appId, label] of collections.flatMap(labelled))
    labels.set(appId, [...(labels.get(appId) ?? []), label]);
  return {
    of: (appId) => labels.get(appId)?.sort().join(", "),
    streamed: (appId) => labels.get(appId)?.includes(STREAMED) === true,
  };
}
