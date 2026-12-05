// The client's collections: the ones it stores for the user and the one it keeps of the games
// installed on this device, each with the apps it holds now.
import type { LibraryList } from "@deck-shelves/core";
import { itemsOf, positiveOf, textOf, tried } from "../../client/values";
import { memberOf, methodOf } from "../shape";

// The client builds its own collections a while after it starts, and reading one before that
// throws inside its store.
export const collectionsReady = (store: unknown): boolean =>
  tried(() => {
    const all = memberOf(store, "allAppsCollection") ?? memberOf(store, "allGamesCollection");
    return memberOf(all, "apps") !== undefined;
  }) === true;

/** The apps a collection holds now, a dynamic one's included. */
export function appIdsOf(collection: unknown): number[] {
  const apps = memberOf(collection, "allApps") ?? memberOf(collection, "visibleApps");
  const ids = itemsOf(apps).map((app) => positiveOf(memberOf(app, "appid") ?? app));
  return Array.from(new Set(ids.filter((id): id is number => id !== undefined)));
}

/** One of the client's own collections, by its id. */
export const collectionOf = (store: unknown, id: string): unknown =>
  tried(() => methodOf(store, "GetCollection")?.(id));

function listOf(collection: unknown): LibraryList | undefined {
  const id = textOf(memberOf(collection, "id"));
  if (id === undefined) return undefined;
  return {
    id,
    name: textOf(memberOf(collection, "displayName")) ?? id,
    dynamic: memberOf(collection, "bIsDynamic") === true,
    appIds: appIdsOf(collection),
  };
}

/** The collections the client lists, each id once. */
export function collectionsOf(store: unknown): LibraryList[] {
  if (!collectionsReady(store)) return [];
  const stored = itemsOf(memberOf(store, "m_mapCollectionsFromStorage"));
  const lists = new Map<string, LibraryList>();
  for (const collection of [...stored, memberOf(store, "localGamesCollection")]) {
    const list = tried(() => listOf(collection));
    if (list && !lists.has(list.id)) lists.set(list.id, list);
  }
  return Array.from(lists.values());
}
