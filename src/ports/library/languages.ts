// The languages the library's games come in: what the client holds of each app, and the lists the
// store gives for the apps the core asks about.
import type { AppLanguages, LanguageLists } from "@deck-shelves/core";
import type { Client } from "../../client/client";

type Readers = Pick<Client, "languages" | "storeLanguages">;

const listsOf = (store: Readers["storeLanguages"], appIds: readonly number[]) =>
  new Map(
    appIds.flatMap((appId): [number, LanguageLists][] => {
      const lists = store.languages(appId);
      return lists ? [[appId, lists]] : [];
    }),
  );

/**
 * The port's member over the client's readers, read at each use: none where the client neither
 * finds an app's overview nor offers a way to ask the store, as while it is still starting.
 */
export function appLanguages({ languages, storeLanguages: store }: Readers) {
  const member: AppLanguages = {
    of: (appId) => languages.languages(appId),
    // The store's reader tells of every app it has a new answer for, whoever asked.
    async lists(appIds, { arrived, signal }) {
      const asked = new Set(appIds);
      const stop = store.subscribe((answered) => {
        const lists = listsOf(
          store,
          answered.filter((appId) => asked.has(appId)),
        );
        if (lists.size > 0) arrived(lists);
      });
      // Every app named is asked for anew: the core keeps the lists and names only the ones due.
      await store.requestOverNetwork(appIds, { signal, olderThan: Date.now() });
      stop();
    },
  };
  return () => (languages.report().lookup || store.report().request ? member : undefined);
}
