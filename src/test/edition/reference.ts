// The reference data: what the 3.4 line does with an invented library. The core's package carries
// the world and reads it as a place would list it; here the same world is put into a stand-in
// client and a stand-in backend, under the client's own names and units.
import type { EnvironmentPort, FriendsActivity, LibraryPort } from "@deck-shelves/core";
import { type Activation, activate } from "@deck-shelves/core/integrations";
import {
  type DeviceRecords,
  referenceSources,
  type World as CoreWorld,
  type WorldApp,
} from "@deck-shelves/core/reference";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { held } from "../../client/values";
import type { FakeClientOptions, FakeOverview } from "./fake-client";

export { referenceLibrary, type WorldApp } from "@deck-shelves/core/reference";

const { resolve } = createRequire(import.meta.url);
const pathOf = (name: string) => resolve(`@deck-shelves/core/reference/fixtures/${name}`);

/** A file of the reference data, by its path in the core's package. */
export const fixture = <T>(name: string): T => JSON.parse(readFileSync(pathOf(name), "utf8")) as T;

/** 2026-10-15T15:00:00Z, the reference clock, in UTC. */
export const CLOCK = Date.parse("2026-10-15T15:00:00Z");

/** The world, with the smart sources another plugin registers in it. */
export type World = CoreWorld & {
  external: CoreWorld["external"] & { smart: Record<string, number[]> };
};

export const world = (): World => fixture<World>("inputs/library.json");

const STATUS: Record<string, number> = { ready: 11, "not-installed": 9, "update-queued": 19 };
const TYPE: Record<string, number> = {
  game: 1,
  software: 2,
  tool: 4,
  demo: 8,
  dlc: 32,
  video: 2048,
  music: 8192,
  shortcut: 1073741824,
};
const RATING = ["unknown", "unsupported", "playable", "verified"];
const CONTROLLER = ["none", "partial", "full"];
const seconds = (iso?: string) => (iso === undefined ? undefined : Date.parse(iso) / 1000);
const statusOf = (app: WorldApp) => (app.status === undefined ? undefined : STATUS[app.status]);

const packed = (app: WorldApp) =>
  [app.machineCompatibility, app.frameCompatibility].reduce(
    (bits, rating, at) => bits | (Math.max(0, RATING.indexOf(rating ?? "")) << (6 + 2 * at)),
    0,
  );

// A shortcut has a copy only when a tool wrote its state there.
function copiesOf(app: WorldApp): unknown[] | undefined {
  if (app.kind === "shortcut" && app.installed === undefined) return undefined;
  const own = {
    clientid: "0",
    installed: app.installed,
    display_status: statusOf(app),
    is_available_on_current_platform: app.availableOnPlatform,
  };
  return [held(own)];
}

const levelIn = (levels: readonly string[], level?: string) =>
  level === undefined ? undefined : levels.indexOf(level);

const ratingsOf = (app: WorldApp) => ({
  steam_deck_compat_category: levelIn(RATING, app.deckCompatibility),
  steam_os_compat_category: levelIn(RATING, app.steamosCompatibility),
  steam_hw_compat_category_packed: app.kind === "shortcut" ? undefined : packed(app),
  xbox_controller_support: levelIn(CONTROLLER, app.controllerSupport),
});

// The client gives every app a playtime and a last-played time, 0 for one never played.
const timesOf = (app: WorldApp) => ({
  minutes_playtime_forever: app.playtimeMinutes ?? 0,
  minutes_playtime_last_two_weeks: app.playtimeTwoWeeksMinutes ?? 0,
  rt_last_time_played: seconds(app.lastPlayed) ?? 0,
  rt_purchased_time: seconds(app.purchasedAt),
  rt_recent_activity_time: seconds(app.recentActivityAt),
  rt_original_release_date: seconds(app.releaseDate) ?? 0,
});

// The client answers an app's store tags by their ids; an app without any has none to answer.
const tagsOf = (app: WorldApp, from: World) => {
  const tags = from.storeTags[String(app.appId)];
  return tags && (() => tags);
};

/** The reference app as the client holds it: its overview, with the client's names and units. */
function overviewOf(app: WorldApp, from: World): FakeOverview {
  return held({
    appid: app.appId,
    GetStoreTags: tagsOf(app, from),
    display_name: app.name,
    sort_as: app.sortAs,
    app_type: TYPE[app.kind ?? ""],
    per_client_data: copiesOf(app),
    remote_per_client_data: app.installedRemote ? [{ clientid: "77", display_status: 11 }] : [],
    visible_in_game_list: app.hidden !== true,
    cloud_available: app.cloudAvailable,
    // The client keeps the size as text.
    size_on_disk: app.sizeOnDiskBytes?.toString(),
    metacritic_score: app.metacritic,
    review_percentage: app.reviewPercent,
    ...ratingsOf(app),
    ...timesOf(app),
  });
}

/** How long before the stand-in client is made a friend was seen stopping a game played lately. */
export const SEEN_AGO_MS = 5 * 60_000;

// As many friends in each app now as the world counts, and one seen stopping a few minutes ago in
// each app it lists as played recently.
function friendsOf(activity: FriendsActivity): unknown[] {
  const now = Object.entries(activity.playingNow).flatMap(([appId, count]) =>
    Array.from({ length: count }, () => ({ m_persona: { m_unGamePlayedAppID: Number(appId) } })),
  );
  const lately = new Date(Date.now() - SEEN_AGO_MS);
  const before = activity.playedRecently.map((appId) => ({
    m_persona: {},
    m_nAppIDLastSeenPlaying: appId,
    m_dtLastSeenPlaying: lately,
  }));
  return [...now, ...before];
}

/** The collection a launcher plugin keeps the shortcuts it streams from the cloud in. */
export const STREAMED = "uc-streamed";

/**
 * The reference world as the client's stores hold it. The world flags two favorites and lists a
 * third app in the collection of that id: the client's own favorites are the flagged ones.
 */
export function clientHolding(from: World): FakeClientOptions {
  const own = from.collections.map((c) => ({ id: c.id, displayName: c.name, apps: [...c.appIds] }));
  const streamed = { id: STREAMED, displayName: "[Unifideck] Microsoft", apps: from.streamed };
  return {
    apps: from.apps.map((app) => overviewOf(app, from)),
    collections: [...own, streamed],
    favorites: from.apps.filter((app) => app.favorite).map((app) => app.appId),
    friends: friendsOf(from.friends),
  };
}

/** The client's names of the store's tags, by the tag's id. */
export const tagNames = (from: World): [number, string][] =>
  Object.entries(from.storeTagNames).map(([tag, name]) => [Number(tag), name]);

const INTERNAL = "internal-0";
const LIBRARIES = [
  { id: INTERNAL, label: "Internal", category: "internal", mounted: true, named: true },
  { id: "sd-1", label: "Card", category: "external", sdCard: true, mounted: true },
  { id: "usb-3", label: "Drive", category: "external", mounted: true, named: true },
  { id: "nas-2", label: "Share", category: "network", mounted: true, named: true },
];

/**
 * The reference world as the backend reads it from the disk: an internal drive, a memory card,
 * another drive and a network share, each installed Steam app in the folder the world names for
 * it, else on the internal drive.
 */
export function backendHolding(from: World) {
  const installed = from.apps.filter((app) => app.installed === true && app.kind !== "shortcut");
  return {
    get_library_locations: () => ({
      supported: true,
      libraries: LIBRARIES,
      appLibrary: Object.fromEntries(
        installed.map((app) => [app.appId, app.libraryId ?? INTERNAL]),
      ),
    }),
    get_shortcut_tags: () => ({ ok: true, tags: from.shortcutTags }),
  };
}

/** The studios the client has loaded the details of. */
export const studios = (from: World): [number, unknown][] =>
  from.apps
    .filter((app) => app.developer || app.publisher)
    .map((app) => [
      app.appId,
      { details: { strDeveloperName: app.developer, strPublisherName: app.publisher } },
    ]);

/** A clock that stays at the reference time, and timers that run only when stepped. */
export function steppedEnvironment(readings: Record<string, unknown> = {}) {
  const due: (() => void)[] = [];
  const environment: EnvironmentPort = {
    clock: { now: () => CLOCK, offsetMinutes: () => 0 },
    timers: {
      set(_ms, run) {
        due.push(run);
        return () => void due.splice(due.indexOf(run) >>> 0, 1);
      },
    },
    device: { read: () => readings, subscribe: () => () => {} },
  };
  const turn = async () => {
    for (let step = 0; step < 50; step += 1) await Promise.resolve();
    for (const run of due.splice(0)) run();
  };
  /** Runs the waiting timers, turn after turn, until the promise settles. */
  async function settled<T>(promise: Promise<T>): Promise<T> {
    let turns = 500;
    const done = () => {
      turns = 0;
    };
    promise.then(done, done);
    while (turns-- > 0) await turn();
    return promise;
  }
  return { environment, settled };
}

/** The core's domain over a library, with the world's other plugin registered as in this line. */
export function coreOver(library: LibraryPort, from: World, environment: EnvironmentPort): Activation {
  const records = fixture<DeviceRecords>("inputs/device-records.json");
  const { lists, tags } = referenceSources(records);
  const core = activate({
    host: {},
    environment,
    library,
    journal: { records: [], next: 1 },
    seed: () => 1,
    lists,
    tags,
  });
  const { api } = core.runtime.global;
  for (const [id, apps] of Object.entries(from.external.sources))
    api.registerShelfSource({ id, resolve: (limit: number) => apps.slice(0, limit) });
  for (const [id, apps] of Object.entries(from.external.smart))
    api.registerSmartShelfSource({ id, resolve: (limit: number) => apps.slice(0, limit) });
  return core;
}
