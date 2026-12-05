// The user's library as the Steam client holds it: every app with what the client's overview
// tells of it, the collections with their apps, and what the client and the plugin's backend know
// of an app besides. The listing is read again only after something says it changed.
import type { AppArt, LibraryApp, LibraryList, LibraryPort, Logger } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { listeners, registered, throttled } from "../../client/notices";
import { itemsOf, positiveOf, textOf, tried } from "../../client/values";
import type { PageMoves } from "../navigation";
import { guarded, isObject, memberOf, methodOf } from "../shape";
import { appOf, type Listing } from "./app";
import { artOf } from "./art";
import { type Folder, kept, NOWHERE, type Placement, placement, shortcutTags } from "./backend";
import { appIdsOf, collectionOf, collectionsOf, collectionsReady } from "./collections";
import { descriptionsOf } from "./descriptions";
import { friendsOf } from "./friends";
import { inUse } from "./in-use";
import { launchersOf } from "./launchers";
import { openers, storeOpener } from "./open";
import { quickActionOf } from "./quick-action";
import { recentOf, screenshotsAllowedOf, screenshotsOf } from "./recent";
import { featureNamesOf, memoryCardName, storeFieldsOf } from "./store";
import type { PowerGuard } from "../power";

export interface LibrarySources {
  readonly client: Client;
  /** Opens the client's pages. */
  readonly navigation: Pick<PageMoves, "open">;
  /** The client runs on Windows or macOS. */
  readonly desktop: boolean;
  /** Calls a method of the plugin's backend. */
  readonly call: (method: string, args?: Readonly<Record<string, unknown>>) => Promise<unknown>;
  /** The signed-in account, which tells the backend whose shortcuts to read. */
  readonly account: () => string | undefined;
  /** Holds what the library loads on a timer while a game runs; without it, nothing is loaded
   *  for the fields the shelves read. */
  readonly guard?: PowerGuard;
}

interface Listed {
  readonly apps: readonly LibraryApp[];
  readonly collections: readonly LibraryList[];
}

const NOTHING: Listed = { apps: [], collections: [] };
const NO_TABS: readonly LibraryList[] = [];

// The client tells of an app's overview on every tick of a download.
const CHANGE_GAP_MS = 5_000;
// A client that has just started may not have listed the library yet: it is asked again for about
// a minute, each wait twice the one before.
const FIRST_RETRY_MS = 500;
const RETRIES = 7;
// The backend reads the disk for these, so its answers are kept for a while.
const FOLDERS_KEPT_MS = 5 * 60_000;
const TAGS_KEPT_MS = 15 * 60_000;

const appsOf = (client: Client) => memberOf(client.apps, "m_mapApps");

// Without the collections' store, the apps being there is all there is to wait for.
function listedYet(client: Client): boolean {
  const apps = appsOf(client);
  if (!isObject(apps)) return false;
  return client.collections === undefined
    ? itemsOf(apps).length > 0
    : collectionsReady(client.collections);
}

// This device's queue holds what it has downloaded too, marked as completed.
function downloading(downloads: unknown): Set<number> {
  const queue = tried(() => methodOf(memberOf(downloads, "m_DownloadItems"), "get")?.("0"));
  const waiting = itemsOf(queue).filter((item) => memberOf(item, "completed") !== true);
  return new Set(waiting.flatMap((item) => positiveOf(memberOf(item, "appid")) ?? []));
}

// An app's storage is its folder's kind: a memory card is an external drive like any other.
function placedIn(placed: Placement, appId: number): Partial<LibraryApp> {
  const folder = textOf(placed.of[String(appId)]);
  const kind = placed.folders.find((known) => known.id === folder)?.kind;
  return folder === undefined ? {} : { libraryFolder: folder, storage: kind };
}

const tagsOf = (tags: Readonly<Record<string, unknown>>, appId: number) => {
  const own = itemsOf(tags[String(appId)]).flatMap((tag) => textOf(tag) ?? []);
  return own.length > 0 ? own : undefined;
};

/** What the backend told last, and the reader of the store's fields. */
interface Beside {
  readonly store: Listing["store"];
  placed(): Placement;
  tags(): Readonly<Record<string, unknown>>;
  /** What the client was asked for an app because a shelf on show reads it. */
  loaded(appId: number): Partial<LibraryApp>;
}

function listingOf(from: LibrarySources, collections: readonly LibraryList[], more: Beside): Listing {
  const { client } = from;
  const isHidden = methodOf(client.collections, "BIsHidden");
  const details = methodOf(memberOf(client.appDetails, "m_mapAppData"), "get");
  const launchers = launchersOf(collections);
  const [placed, tags] = [more.placed(), more.tags()];
  // Only a shortcut has a launcher and tags of its own.
  const ofShortcut = (appId: number) => ({
    launcher: launchers.of(appId),
    streamed: launchers.streamed(appId) || undefined,
    launcherTags: tagsOf(tags, appId),
  });
  return {
    desktop: from.desktop,
    favorites: new Set(appIdsOf(collectionOf(client.collections, "favorite"))),
    downloading: downloading(client.downloads),
    // The overview takes a while to say that a game was hidden; the collections know at once.
    hidden: (appId) => tried(() => isHidden?.(appId)) === true,
    details: (appId) => details?.(appId),
    store: more.store,
    beside: (appId, shortcut) => ({
      ...placedIn(placed, appId),
      ...more.loaded(appId),
      ...(shortcut ? ofShortcut(appId) : {}),
    }),
  };
}

// One overview at a time, so one the client changed the shape of costs only itself.
function appOrFailure(raw: unknown, listing: Listing): LibraryApp | "failed" | undefined {
  try {
    return appOf(raw, listing);
  } catch {
    return "failed";
  }
}

function read(from: LibrarySources, more: Beside, log: Logger): Listed {
  const collections = collectionsOf(from.client.collections);
  const listing = listingOf(from, collections, more);
  const answers = itemsOf(appsOf(from.client)).map((raw) => appOrFailure(raw, listing));
  const failed = answers.filter((answer) => answer === "failed").length;
  if (failed > 0) log.warn("some of the client's apps could not be read", { count: failed });
  return {
    apps: answers.filter((answer) => answer !== undefined && answer !== "failed"),
    collections,
  };
}

// The collections' store tells its own changes where it has a way to.
function followCollections(store: unknown, changed: () => void, log: Logger): () => void {
  const on = methodOf(store, "on");
  if (!on) return () => {};
  guarded(log, "the collections' changes are not heard", () => on("change", changed));
  return () =>
    void guarded(log, "the collections' changes are still heard", () =>
      methodOf(store, "off")?.("change", changed),
    );
}

// A card with no name of its own takes the client's text for one.
const namedBy = (texts: unknown) => (folder: Folder) => ({
  id: folder.id,
  name: folder.card && !folder.named ? (memoryCardName(texts) ?? folder.name) : folder.name,
  kind: folder.kind,
  mounted: folder.mounted,
});

// Each card asks for its app's art after every notice of the library; an app's art is read once
// until the client tells a change or the art's revision is renewed.
function artKept(client: Client, revision: () => number) {
  let known = new Map<number, AppArt>();
  let at = revision();
  return {
    art(appId: number): AppArt {
      if (at !== revision()) [known, at] = [new Map(), revision()];
      const art = known.get(appId) ?? artOf(client, appId, at);
      known.set(appId, art);
      return art;
    },
    forget: () => void known.clear(),
  };
}

/** The members that only read the client or the backend when the core asks. */
function asked(
  from: LibrarySources,
  art: (appId: number) => AppArt,
  friends: Pick<LibraryPort, "friends" | "friendsIn">,
  log: Logger,
): Partial<LibraryPort> {
  const { client, call } = from;
  const open = openers(from.navigation, log);
  const shots = screenshotsOf(client);
  return {
    ...open,
    ...storeOpener(client, log),
    friends: friends.friends,
    friendsIn: friends.friendsIn,
    art: async (appId) => art(appId),
    descriptions: descriptionsOf(client),
    quickAction: quickActionOf(client, open.openApp),
    folders: async () => (await placement(call)).folders.map(namedBy(client.texts)),
    featureNames: () => featureNamesOf(client.texts),
    recent: async () => recentOf(client.collections),
    ...(shots ? { screenshots: shots } : {}),
    screenshotsAllowed: screenshotsAllowedOf(client),
  };
}

/** The port, and what stops it following the client. */
export function libraryPort(from: LibrarySources, log: Logger) {
  const heard = listeners<{ readonly apps?: readonly number[] }>(log);
  let listed: Listed | undefined;
  let loaded = false;
  let stopped = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  // The client writes an image the user changes over the old one, at the same address: a new
  // revision is what makes it load again.
  let artRevision = Date.now();
  const arts = artKept(from.client, () => artRevision);

  // The apps a burst of notices named; all of them once one named none.
  let named: Set<number> | undefined = new Set();
  const changed = throttled(CHANGE_GAP_MS, () => {
    listed = undefined;
    const apps = named ? [...named] : undefined;
    named = new Set();
    heard.tell(apps ? { apps } : {});
  });
  const outdate = (apps?: readonly number[]) => {
    named = apps && named ? new Set([...named, ...apps]) : undefined;
    changed.call();
  };
  // An answer of the backend changes a listing that was read without it, and nothing before one.
  // One that comes after the stop is told to nobody.
  const outdated = () => {
    if (listed && !stopped) outdate();
  };
  const friends = friendsOf(from.client);
  const loading = from.guard
    ? inUse({
        client: from.client,
        guard: from.guard,
        apps: () => current().apps,
        loaded: (apps) => outdate(apps),
        friends: friends.renewFriends,
        friendsMoved: (apps) => heard.tell({ apps }),
      })
    : undefined;
  const placed = kept(() => placement(from.call), FOLDERS_KEPT_MS, outdated, NOWHERE);
  const more: Beside = {
    store: storeFieldsOf(from.client),
    placed,
    tags: kept(() => shortcutTags(from.call, from.account()), TAGS_KEPT_MS, outdated, {}),
    loaded: (appId) => loading?.achievements(appId) ?? {},
  };
  // Asked when the port is made, so the first listing has the answers whenever the backend is
  // quick, and again on a read once they are old: no timer keeps them fresh.
  const askBackend = () => {
    more.placed();
    more.tags();
  };
  const current = (): Listed => {
    if (!loaded) return NOTHING;
    askBackend();
    listed ??= guarded(log, "the library was not read", () => read(from, more, log));
    return listed ?? NOTHING;
  };
  const load = (): boolean => {
    loaded ||= listedYet(from.client);
    if (loaded) outdate();
    return loaded;
  };
  const wait = (ms: number, left: number) => {
    if (left === 0 || load()) return;
    retry = setTimeout(() => wait(ms * 2, left - 1), ms);
  };
  const noticed = () => {
    arts.forget();
    if (loaded) outdate();
    else load();
  };

  const stops = [
    registered(log, memberOf(from.client.steam, "Apps"), "RegisterForAppOverviewChanges", noticed),
    followCollections(from.client.collections, noticed, log),
    () => changed.stop(),
    () => clearTimeout(retry),
    () => loading?.stop(),
  ];
  wait(FIRST_RETRY_MS, RETRIES);
  askBackend();

  const port: LibraryPort = {
    get loaded() {
      return loaded;
    },
    apps: () => current().apps,
    collections: () => current().collections,
    // The client's own tabs are the ones the core already knows; it keeps no other list of them.
    tabs: () => NO_TABS,
    subscribe: (listener) => heard.add(listener),
    ...asked(from, arts.art, friends, log),
    ...(loading ? { fieldsInUse: loading.fieldsInUse } : {}),
  };
  return {
    port,
    /** The library folders may have changed: they are asked for again. */
    renewFolders(): void {
      placed.renew();
    },
    /** Makes every app's art load again, and says so; no app's own fields changed. */
    renewArt() {
      if (stopped) return;
      artRevision = Date.now();
      heard.tell({ apps: [] });
    },
    stop() {
      stopped = true;
      for (const stop of stops) stop();
    },
  };
}
