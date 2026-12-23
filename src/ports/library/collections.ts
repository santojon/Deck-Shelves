// The client's collections: the ones it stores for the user and the one it keeps of the games
// installed on this device, each with the apps it holds now.
import type { LibraryList } from "@deck-shelves/core";
import type { Collection } from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { positiveOf } from "../../client/values";

/** The apps a collection holds now, a dynamic one's included. */
export function appIdsOf(collection: Collection | undefined): number[] {
  const ids = (collection?.appIds ?? collection?.visibleAppIds ?? []).map(positiveOf);
  return Array.from(new Set(ids.filter((id): id is number => id !== undefined)));
}

const listOf = (collection: Collection): LibraryList => ({
  id: collection.id,
  name: collection.name ?? collection.id,
  dynamic: collection.dynamic,
  appIds: appIdsOf(collection),
});

/** The collections the client lists, each id once; none until the client has built its own. */
export function collectionsOf(client: Pick<Client, "collections">): LibraryList[] {
  const lists = new Map<string, LibraryList>();
  for (const collection of client.collections.collections())
    if (!lists.has(collection.id)) lists.set(collection.id, listOf(collection));
  return Array.from(lists.values());
}
