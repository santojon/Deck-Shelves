// One app as the core lists it, read off the client's own overview of it. What the overview does
// not hold is left out, never written as zero or false.
import type { LibraryApp } from "@deck-shelves/core";
import {
  flagOf,
  held,
  itemsOf,
  numberOf,
  positiveOf,
  textOf,
  timeOf,
  tried,
} from "../../client/values";
import { memberOf, methodOf } from "../shape";

/** What an overview does not tell by itself, read once for a whole listing. */
export interface Listing {
  /** A desktop client never says that an app does not run on it. */
  readonly desktop: boolean;
  readonly favorites: ReadonlySet<number>;
  /** The apps this device is still downloading. */
  readonly downloading: ReadonlySet<number>;
  hidden(appId: number): boolean;
  /** The app's details, when the client has loaded them. */
  details(appId: number): unknown;
  /** What the store says of an overview. */
  store(raw: unknown): Partial<LibraryApp>;
  /** What only the backend and the collections tell of an app. */
  beside(appId: number, shortcut: boolean): Partial<LibraryApp>;
}

const SHORTCUT = 1073741824;

// The client's app types. Guides, drivers, hardware and comics have no kind of their own, and a
// type the client adds later counts as a tool.
const KINDS: Readonly<Record<number, string>> = {
  1: "game",
  2: "software",
  4: "tool",
  8: "demo",
  32: "dlc",
  64: "other",
  128: "other",
  256: "config",
  512: "other",
  2048: "video",
  8192: "soundtrack",
  32768: "other",
  65536: "beta",
  [SHORTCUT]: "shortcut",
};

const RATINGS = ["unknown", "unsupported", "playable", "verified"];
const CONTROLLER = ["none", "partial", "full"];
const READY_TO_LAUNCH = 11;
// Updating, update paused, queued, required and failed.
const UPDATE_WAITING = new Set([6, 18, 19, 20, 39]);
const CLOUD_FLAGS = ["bCloudAvailable", "cloud_available", "b_cloud_available"];

function kindOf(type: unknown): string | undefined {
  const known = numberOf(type);
  return known === undefined ? undefined : (KINDS[known] ?? "tool");
}

/** The copies of an app the client knows: this device's, and the account's other devices'. */
interface Copies {
  readonly here: readonly unknown[];
  readonly local: unknown;
  readonly others: readonly unknown[];
}

function copiesOf(raw: unknown): Copies {
  const here = itemsOf(memberOf(raw, "per_client_data"));
  const local = here.find((copy) => String(memberOf(copy, "clientid")) === "0");
  const remote = itemsOf(memberOf(raw, "remote_per_client_data"));
  return { here, local, others: remote.length > 0 ? remote : here.filter((c) => c !== local) };
}

const statusOf = (copy: unknown) => numberOf(memberOf(copy, "display_status")) ?? 0;

const copyInstalled = (copy: unknown) =>
  flagOf(memberOf(copy, "installed")) ?? statusOf(copy) === READY_TO_LAUNCH;

// The client keeps the size as text.
function sizeOf(raw: unknown): number | undefined {
  const size = memberOf(raw, "size_on_disk");
  return positiveOf(typeof size === "string" ? Number(size) : size);
}

// Another device's copy never counts: with copies listed, only this device's says.
function storeAppInstalled(raw: unknown, copies: Copies): boolean | undefined {
  if (copies.here.length > 0) return copies.local !== undefined && copyInstalled(copies.local);
  return flagOf(memberOf(raw, "installed")) ?? (sizeOf(raw) === undefined ? undefined : true);
}

// A shortcut has a copy only when a tool wrote its state there. Without one, taking space on the
// disk or having been played on this device tells.
function shortcutInstalled(raw: unknown, copies: Copies): boolean {
  const said = flagOf(memberOf(copies.local, "installed"));
  if (said !== undefined) return said;
  const signs = [memberOf(raw, "size_on_disk"), memberOf(raw, "rt_last_time_locally_played")];
  if (signs.some((sign) => sign !== undefined)) return signs.some((sign) => Number(sign) > 0);
  return memberOf(raw, "installed") === true;
}

function updateWaits(copy: unknown): boolean {
  const moving = ["bytes_to_download", "bytes_to_stage"].some(
    (name) => positiveOf(memberOf(copy, name)) !== undefined,
  );
  return UPDATE_WAITING.has(statusOf(copy)) || moving;
}

// Ready to play on another of the account's devices, as far as the client tracks its copies.
const installedElsewhere = (copies: Copies) =>
  copies.others.some((copy) => statusOf(copy) === READY_TO_LAUNCH);

// An installed app can read as ready while its update still sits in this device's queue.
function updatePending(shown: unknown, queued: boolean): boolean | undefined {
  if (shown === undefined) return queued || undefined;
  return updateWaits(shown) || queued;
}

const availableHere = (local: unknown, desktop: boolean) =>
  flagOf(memberOf(local, "is_available_on_current_platform")) ?? (desktop ? false : undefined);

function installState(raw: unknown, appId: number, shortcut: boolean, listing: Listing) {
  const copies = copiesOf(raw);
  const shown = copies.local ?? copies.here[0];
  const installed = shortcut ? shortcutInstalled(raw, copies) : storeAppInstalled(raw, copies);
  return {
    installed,
    installedElsewhere: installedElsewhere(copies),
    updatePending: updatePending(shown, installed === true && listing.downloading.has(appId)),
    displayStatus: positiveOf(memberOf(shown, "display_status")),
    availableHere: availableHere(copies.local, listing.desktop),
  };
}

// The rating the client names for the device, else that device's two bits of the packed ratings.
function ratingOf(raw: unknown, named: string | undefined, shift: number): string | undefined {
  const own = named === undefined ? undefined : numberOf(memberOf(raw, named));
  const packed = numberOf(memberOf(raw, "steam_hw_compat_category_packed"));
  const level = own ?? (packed === undefined ? undefined : (packed >> shift) & 3);
  return level === undefined ? undefined : RATINGS[level];
}

const ratings = (raw: unknown) => ({
  deckCompatibility: ratingOf(raw, "steam_deck_compat_category", 0),
  steamosCompatibility: ratingOf(raw, "steam_os_compat_category", 4),
  machineCompatibility: ratingOf(raw, undefined, 6),
  frameCompatibility: ratingOf(raw, undefined, 8),
  controllerSupport: CONTROLLER[numberOf(memberOf(raw, "xbox_controller_support")) ?? -1],
});

const times = (raw: unknown) => ({
  playtimeMinutes: numberOf(memberOf(raw, "minutes_playtime_forever")),
  playtimeTwoWeeksMinutes: numberOf(memberOf(raw, "minutes_playtime_last_two_weeks")),
  lastPlayed: timeOf(memberOf(raw, "rt_last_time_played")),
  purchased: timeOf(memberOf(raw, "rt_purchased_time")),
  recentActivity: timeOf(memberOf(raw, "rt_recent_activity_time")),
  released:
    timeOf(memberOf(raw, "rt_original_release_date")) ??
    timeOf(memberOf(raw, "rt_steam_release_date")),
});

const one = (name: unknown) => {
  const text = textOf(name);
  return text === undefined ? undefined : [text];
};

function flags(raw: unknown, appId: number, listing: Listing) {
  const details = memberOf(listing.details(appId), "details");
  return {
    favorite: listing.favorites.has(appId),
    hidden: memberOf(raw, "visible_in_game_list") === false || listing.hidden(appId),
    cloudSaves: CLOUD_FLAGS.map((name) => flagOf(memberOf(raw, name))).find(
      (flag) => flag !== undefined,
    ),
    familyShared: flagOf(tried(() => methodOf(raw, "BIsBorrowed")?.())),
    // The client lists it, so the account has it: as a purchase, a loan or a shortcut.
    owned: true,
    sizeOnDiskBytes: sizeOf(raw),
    metacritic: numberOf(memberOf(raw, "metacritic_score")),
    reviewPercent: positiveOf(memberOf(raw, "review_percentage")),
    developers: one(memberOf(details, "strDeveloperName")),
    publishers: one(memberOf(details, "strPublisherName")),
  };
}

/** The app an overview describes, or none for an entry without an id or a name. */
export function appOf(raw: unknown, listing: Listing): LibraryApp | undefined {
  const appId = positiveOf(memberOf(raw, "appid"));
  const name = textOf(memberOf(raw, "display_name"));
  if (appId === undefined || name === undefined) return undefined;
  const type = memberOf(raw, "app_type");
  return held({
    appId,
    name,
    sortAs: textOf(memberOf(raw, "sort_as")),
    kind: kindOf(type),
    ...installState(raw, appId, type === SHORTCUT, listing),
    ...flags(raw, appId, listing),
    ...ratings(raw),
    ...times(raw),
    ...listing.store(raw),
    ...listing.beside(appId, type === SHORTCUT),
  });
}
