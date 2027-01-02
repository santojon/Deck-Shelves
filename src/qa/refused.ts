// What the plugin can change outside its own settings, refused on fixture data: a collection or a
// download the user has would stay changed after the build is gone.
import type { LibraryPort, QuickAction, QuickActionKind, SteamCollectionsPort } from "@deck-shelves/core";
import type { ScreensOptions } from "@deck-shelves/core/presentation";

const refused = async () => ({ ok: false, reason: "not-offered" }) as const;

/** The user's collections, told as they are and never changed. */
export const keptCollections = (port: SteamCollectionsPort): SteamCollectionsPort => ({
  create: refused,
  ...(port.createDynamic && { createDynamic: refused }),
  rename: refused,
  add: refused,
  remove: refused,
  delete: refused,
  report: () => port.report(),
});

const ON_DOWNLOADS: ReadonlySet<QuickActionKind> = new Set(["update", "pause"]);

const withoutDownloads = (action: QuickAction | undefined): QuickAction | undefined =>
  action && ON_DOWNLOADS.has(action.kind) ? { ...action, run: () => {} } : action;

/** The library whose quick actions are all told, and the ones on a download do nothing. */
export function keptDownloads(port: LibraryPort): LibraryPort {
  if (!port.quickAction) return port;
  const quickAction = (appId: number) => withoutDownloads(port.quickAction?.(appId));
  const get = (target: LibraryPort, key: string | symbol) =>
    key === "quickAction" ? quickAction : Reflect.get(target, key);
  return new Proxy(port, { get });
}

/** The cache groups with the earlier release's told and never cleared: its box of art is on disk. */
export const keptCaches = (caches: ScreensOptions["caches"]): ScreensOptions["caches"] =>
  caches?.earlier && { ...caches, earlier: { ...caches.earlier, clear: () => {} } };
