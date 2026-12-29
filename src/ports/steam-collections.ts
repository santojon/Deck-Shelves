// The changes to the user's Steam collections, as the client's own editor makes them.
import type { SteamCollectionsPort } from "@deck-shelves/core";
import type { CollectionEditor } from "@open-gaming-tools/steam";

/**
 * The port over the client's editor. `answered` runs as each change comes back, before whoever
 * asked for it reads the library again.
 */
export function steamCollectionsPort(
  editor: CollectionEditor,
  answered: () => void,
): SteamCollectionsPort {
  const told = <T>(change: Promise<T>) => change.finally(answered);
  return {
    create: (name, appIds) => told(editor.create(name, appIds)),
    createDynamic: (name, filter) => told(editor.createDynamic(name, filter)),
    rename: (id, name) => told(editor.rename(id, name)),
    add: (id, appIds) => told(editor.add(id, appIds)),
    remove: (id, appIds) => told(editor.remove(id, appIds)),
    delete: (id) => told(editor.delete(id)),
    report: () => editor.report(),
  };
}
