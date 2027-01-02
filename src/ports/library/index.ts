// The user's library as the Steam client holds it: every app with what the client's overview
// tells of it, the collections with their apps, and what the client and the plugin's backend know
// of an app besides. The listing is read again only after something says it changed.
import type { AppArt, LibraryApp, LibraryList, LibraryPort, Logger } from "@deck-shelves/core";
import type { AppOverview, ClientTexts } from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { listeners, throttled } from "../../client/notices";
import { itemsOf, positiveOf, textOf } from "../../client/values";
import type { PageMoves } from "../navigation";
import { guarded } from "../shape";
import { appOf, type Listing, SHORTCUT } from "./app";
import { artOf } from "./art";
import { type Folder, kept, NOWHERE, type Placement, placement, shortcutTags } from "./backend";
import { appIdsOf, collectionsOf } from "./collections";
import { descriptionsOf } from "./descriptions";
import { friendsOf } from "./friends";
import { inUse } from "./in-use";
import { appLanguages } from "./languages";
import { launchersOf } from "./launchers";
import { openers, storeOpener } from "./open";
import { quickActionOf } from "./quick-action";
import { recentOf, screenshotsAllowedOf, screenshotsOf } from "./recent";
import { appPagesLeft } from "./pages-left";
import { featureNamesOf, memoryCardName, storeFieldsOf } from "./store";
import { saidBy, settling } from "./settling";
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
// A client that has just started may not have listed the library yet: the port lists it as soon as
// the client has, within about a minute.
const FIRST_RETRY_MS = 500;
const RETRIES = 7;
// The client fills the user's collections from its cloud copy after it has listed the apps. Where
// its store tells no change, collections that moved since the listing make it read again, for
// about eight minutes after the library is listed.
const FIRST_LISTS_CHECK_MS = 1000;
const LISTS_CHECKS = 9;
// The backend reads the disk for these, so its answers are kept for a while.
const FOLDERS_KEPT_MS = 5 * 60_000;
const TAGS_KEPT_MS = 15 * 60_000;
// The art of apps whose details or page come in a burst is told as one change.
const ART_GAP_MS = 1_000;
// The client is asked for at most this many apps' details at a time for their art; an ask that
// brings no answer in this long gives its place to the next.
const DETAILS_AT_ONCE = 30;
const DETAILS_ANSWER_MS = 30_000;

// The client can fill its collections before it lists the apps: the library is listed once the
// apps are there, and the collections too where the client holds them. A library still empty at
// the last ask is taken as it is.
function listedYet(client: Client, last: boolean): boolean {
  const apps = client.apps.report();
  if (!apps.store || (apps.listed === 0 && !last)) return false;
  return client.collections.report().store ? client.collections.ready() : true;
}

const sameLists = (one: readonly LibraryList[], other: readonly LibraryList[]) =>
  JSON.stringify(one) === JSON.stringify(other);

// This device's queue holds what it has downloaded too, marked as completed.
function downloading(client: Pick<Client, "downloads">): Set<number> {
  const waiting = client.downloads.items().filter((item) => item.completed !== true);
  return new Set(waiting.flatMap((item) => positiveOf(item.appId) ?? []));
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
  /** What the client says of the shortcuts installed here counts already. */
  shortcutsKnown(): boolean;
  /** What the client was asked for an app because a shelf on show reads it. */
  loaded(appId: number): Partial<LibraryApp>;
  readsPrivate(): boolean;
  readsScheduled(): boolean;
}

// Each answer reads the client's whole queue, and the apps with no open download share one.
function scheduledIn(client: Client, open: ReadonlySet<number>) {
  const answers = new Map<number | "other", boolean | undefined>();
  return (appId: number) => {
    const key = open.has(appId) ? appId : "other";
    if (!answers.has(key)) answers.set(key, client.scheduledUpdates.isScheduled(appId));
    return answers.get(key);
  };
}

function listingOf(from: LibrarySources, collections: readonly LibraryList[], more: Beside): Listing {
  const { client } = from;
  const launchers = launchersOf(collections);
  const [placed, tags] = [more.placed(), more.tags()];
  const readsPrivate = more.readsPrivate();
  const open = downloading(client);
  // Only a shortcut has a launcher and tags of its own.
  const ofShortcut = (appId: number) => ({
    launcher: launchers.of(appId),
    streamed: launchers.streamed(appId) || undefined,
    launcherTags: tagsOf(tags, appId),
  });
  return {
    desktop: from.desktop,
    favorites: new Set(appIdsOf(client.collections.collection("favorite"))),
    downloading: open,
    // The overview takes a while to say that a game was hidden; the collections know at once.
    hidden: (appId) => client.collections.hidden(appId) === true,
    private: (appId) => (readsPrivate ? client.apps.isPrivate(appId) : undefined),
    listsScheduled: more.readsScheduled(),
    scheduled: scheduledIn(client, open),
    shortcutsKnown: more.shortcutsKnown(),
    details: (appId) => client.appDetails.details(appId),
    store: more.store,
    beside: (appId, shortcut) => ({
      ...placedIn(placed, appId),
      ...more.loaded(appId),
      ...(shortcut ? ofShortcut(appId) : {}),
    }),
  };
}

// One overview at a time, so one the client changed the shape of costs only itself.
function appOrFailure(overview: AppOverview, listing: Listing): LibraryApp | "failed" | undefined {
  try {
    return appOf(overview, listing);
  } catch {
    return "failed";
  }
}

function read(from: LibrarySources, more: Beside, log: Logger): Listed {
  const began = Date.now();
  const collections = collectionsOf(from.client);
  const listing = listingOf(from, collections, more);
  const answers = from.client.apps.overviews().map((overview) => appOrFailure(overview, listing));
  const failed = answers.filter((answer) => answer === "failed").length;
  if (failed > 0) log.warn("some of the client's apps could not be read", { count: failed });
  const apps = answers.filter((answer) => answer !== undefined && answer !== "failed");
  log.debug("the library was read", {
    apps: apps.length,
    collections: collections.length,
    ms: Date.now() - began,
  });
  return { apps, collections };
}

// A card with no name of its own takes the client's text for one.
export const namedBy = (texts: ClientTexts) => (folder: Folder) => ({
  id: folder.id,
  name: folder.card && !folder.named ? (memoryCardName(texts) ?? folder.name) : folder.name,
  kind: folder.kind,
  mounted: folder.mounted,
});

// Each card asks for its app's art after every notice of the library; an app's art is read once
// until the client tells that it changed, and `changed` hears the app then.
function artKept(client: Client, changed: (appId: number) => void) {
  const known = new Map<number, { readonly art: AppArt; readonly stop: () => void }>();
  const forget = (appId: number) => {
    known.get(appId)?.stop();
    known.delete(appId);
  };
  const read = (appId: number) => {
    const stop = client.art.subscribe(appId, () => {
      forget(appId);
      changed(appId);
    });
    const kept = { art: artOf(client, appId), stop };
    known.set(appId, kept);
    return kept;
  };
  return {
    art: (appId: number): AppArt => (known.get(appId) ?? read(appId)).art,
    forget,
    stop: () => {
      for (const appId of [...known.keys()]) forget(appId);
    },
  };
}

/** `free`, run the first time the returned call runs. */
function once(free: () => void): () => void {
  let held = true;
  return () => {
    if (held) free();
    held = false;
  };
}

// The details name the art behind an app's page and its logo, and the client loads them only once
// asked: they are asked once per app, and `arrived` hears the apps whose details came.
function detailsOnce(client: Client, arrived: (appId: number) => void) {
  const asked = new Set<number>();
  let asking = 0;
  const wanted = (appId: number) =>
    !asked.has(appId) &&
    asking < DETAILS_AT_ONCE &&
    client.appDetails.details(appId) === undefined &&
    client.apps.overview(appId)?.type !== SHORTCUT;
  return (appId: number) => {
    if (!wanted(appId) || !client.appDetails.report().detailsRequest) return;
    asked.add(appId);
    asking += 1;
    const free = once(() => {
      asking -= 1;
    });
    const late = setTimeout(free, DETAILS_ANSWER_MS);
    const answered = () => {
      clearTimeout(late);
      free();
    };
    void client.appDetails.requestDetails(appId).then(() => {
      answered();
      if (client.appDetails.details(appId) !== undefined) arrived(appId);
    }, answered);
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
    recent: async () => recentOf(client),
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
  // The apps whose art changed in a burst, told as one change of theirs.
  let artMoved = new Set<number>();
  const artTold = throttled(ART_GAP_MS, () => {
    const apps = [...artMoved];
    artMoved = new Set();
    if (!stopped && apps.length > 0) heard.tell({ apps });
  });
  const artChanged = (appId: number) => {
    artMoved.add(appId);
    artTold.call();
  };
  const arts = artKept(from.client, artChanged);
  const askDetails = detailsOnce(from.client, (appId) => {
    arts.forget(appId);
    artChanged(appId);
  });
  const art = (appId: number) => {
    askDetails(appId);
    return arts.art(appId);
  };
  // The user sets an app's art on its page.
  const pages = appPagesLeft(from.client.mainWindow(), (appId) => {
    arts.forget(appId);
    log.debug("an app's page was left");
    artChanged(appId);
  });

  // The apps a burst of notices named; all of them once one named none.
  let named: Set<number> | undefined = new Set();
  const changed = throttled(CHANGE_GAP_MS, () => {
    listed = undefined;
    const apps = named ? [...named] : undefined;
    named = new Set();
    log.debug("the library changed", { apps: apps?.length ?? "all" });
    heard.tell(apps ? { apps } : {});
    loading?.listed();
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
  const relist = () => {
    if (!listed) return;
    listed = undefined;
    // Told after the core has taken the new fields, as it is in the middle of it now.
    queueMicrotask(() => {
      if (!stopped) outdate();
    });
  };
  const shortcuts = settling(
    () => saidBy(from.client.apps),
    () => {
      named = undefined;
      changed.now();
    },
  );
  const friends = friendsOf(from.client);
  const loading = from.guard
    ? inUse({
        client: from.client,
        guard: from.guard,
        apps: () => current().apps,
        loaded: (apps) => outdate(apps),
        // Told at once, as what the listing has of them is another account's.
        forgotten: (apps) => {
          listed = undefined;
          heard.tell({ apps });
        },
        friends: friends.renewFriends,
        friendsMoved: (apps) => heard.tell({ apps }),
        moreAsked: relist,
        scheduledMoved: () => outdate(),
      })
    : undefined;
  const placed = kept(
    () => placement(from.call),
    FOLDERS_KEPT_MS,
    outdated,
    NOWHERE,
    from.guard,
  );
  const tags = kept(
    () => shortcutTags(from.call, from.account()),
    TAGS_KEPT_MS,
    outdated,
    {},
  );
  const more: Beside = {
    store: storeFieldsOf(from.client.apps),
    placed,
    tags,
    shortcutsKnown: shortcuts.known,
    loaded: (appId) => loading?.achievements(appId) ?? {},
    readsPrivate: () => loading?.readsPrivate() ?? false,
    readsScheduled: () => loading?.readsScheduled() ?? false,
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
  const load = (last = false): boolean => {
    const before = loaded;
    loaded ||= listedYet(from.client, last);
    if (loaded && !before) shortcuts.start();
    if (loaded) outdate();
    return loaded;
  };
  const listsMoved = () => {
    if (listed && !sameLists(listed.collections, collectionsOf(from.client))) outdate();
  };
  const checkLists = (ms: number, left: number) => {
    listsMoved();
    if (left > 0) retry = setTimeout(() => checkLists(ms * 2, left - 1), ms);
  };
  const followLists = () => {
    if (!from.client.collections.report().registered) checkLists(FIRST_LISTS_CHECK_MS, LISTS_CHECKS);
  };
  const untilListed = (ms: number, left: number) => {
    if (left === 0) return;
    if (load(left === 1)) followLists();
    else retry = setTimeout(() => untilListed(ms * 2, left - 1), ms);
  };
  const noticed = () => {
    if (loaded) outdate();
    else load();
  };

  const stops = [
    from.client.apps.subscribe(noticed),
    from.client.collections.subscribe(noticed),
    () => changed.stop(),
    () => clearTimeout(retry),
    () => loading?.stop(),
    shortcuts.stop,
    placed.stop,
    tags.stop,
    () => artTold.stop(),
    pages.stop,
    arts.stop,
  ];
  untilListed(FIRST_RETRY_MS, RETRIES);
  askBackend();

  const languages = appLanguages(from.client);
  const port: LibraryPort = {
    get loaded() {
      return loaded;
    },
    get languages() {
      return languages();
    },
    apps: () => current().apps,
    collections: () => current().collections,
    // The client's own tabs are the ones the core already knows; it keeps no other list of them.
    tabs: () => NO_TABS,
    untold: () => (from.client.apps.report().privateApps ? [] : ["game.private"]),
    subscribe: (listener) => heard.add(listener),
    ...asked(from, art, friends, log),
    ...(loading ? { fieldsInUse: loading.fieldsInUse } : {}),
  };
  return {
    port,
    /** The library folders may have changed: they are asked for again. */
    renewFolders(): void {
      placed.renew();
    },
    /** The plugin changed a collection: the next read has the client's collections, and the notice
     *  that has the whole library read again follows. */
    renewCollections(): void {
      if (stopped || !listed) return;
      const collections = guarded(log, "the collections were not read", () =>
        collectionsOf(from.client),
      );
      if (collections) listed = { ...listed, collections };
      outdate();
    },
    /** The Home built again can be in a window the client made anew: the apps' pages are
     *  followed there. */
    renewArt() {
      if (!stopped) pages.follow();
    },
    stop() {
      stopped = true;
      for (const stop of stops) stop();
    },
  };
}
