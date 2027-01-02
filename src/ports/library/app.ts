// One app as the core lists it, read off the client's own overview of it. What the overview does
// not hold is left out, never written as zero or false.
import type { LibraryApp } from "@deck-shelves/core";
import type { AppCopy, AppDetails, AppOverview } from "@open-gaming-tools/steam";
import { held, numberOf, positiveOf, textOf, timeOf } from "../../client/values";

/** What an overview does not tell by itself, read once for a whole listing. */
export interface Listing {
  /** A desktop client never says that an app does not run on it. */
  readonly desktop: boolean;
  readonly favorites: ReadonlySet<number>;
  /** The apps this device is still downloading. */
  readonly downloading: ReadonlySet<number>;
  hidden(appId: number): boolean;
  private(appId: number): boolean | undefined;
  readonly listsScheduled: boolean;
  scheduled(appId: number): boolean | undefined;
  /** What the client says of the shortcuts installed here counts already. */
  readonly shortcutsKnown: boolean;
  /** The app's details, when the client has loaded them. */
  details(appId: number): AppDetails | undefined;
  /** What the store says of an overview. */
  store(overview: AppOverview): Partial<LibraryApp>;
  /** What only the backend and the collections tell of an app. */
  beside(appId: number, shortcut: boolean): Partial<LibraryApp>;
}

export const SHORTCUT = 1073741824;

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
// Those of a shortcut with no copy listed yet, where a zero tells nothing.
const EARLY_RATINGS = [undefined, ...RATINGS.slice(1)];
const CONTROLLER = ["none", "partial", "full"];
const READY_TO_LAUNCH = 11;
// Updating, update paused, queued, required and failed.
const UPDATE_WAITING = new Set([6, 18, 19, 20, 39]);

function kindOf(type: number | undefined): string | undefined {
  return type === undefined ? undefined : (KINDS[type] ?? "tool");
}

const PLAYED: ReadonlySet<string | undefined> = new Set(["game", "demo", "beta", undefined]);

/** Whether an app is played, as far as the client tells: not a tool, a soundtrack or a program. */
export const isPlayed = (overview: AppOverview | undefined): boolean =>
  PLAYED.has(kindOf(overview?.type));

/** The copies of an app the client knows: this device's, and the account's other devices'. */
interface Copies {
  readonly here: readonly AppCopy[];
  readonly local: AppCopy | undefined;
  readonly others: readonly AppCopy[];
}

export function copiesOf(overview: Pick<AppOverview, "copies" | "remoteCopies">): Copies {
  const here = overview.copies ?? [];
  const local = here.find((copy) => copy.clientId === "0");
  const remote = overview.remoteCopies ?? [];
  return { here, local, others: remote.length > 0 ? remote : here.filter((c) => c !== local) };
}

const statusOf = (copy: AppCopy | undefined) => copy?.displayStatus ?? 0;

const copyInstalled = (copy: AppCopy) => copy.installed ?? statusOf(copy) === READY_TO_LAUNCH;

// The client lists the app on other devices of the account and not on this one.
export const onlyElsewhere = ({ local, others }: Copies) =>
  local === undefined && others.length > 0;

// The client can list an app before any of its copies.
const noneListed = ({ here, others }: Copies) => here.length === 0 && others.length === 0;

const sizeOf = (overview: AppOverview) => positiveOf(overview.sizeOnDisk);

// The overview's own mark is for the whole account, so it never says that an app is installed here.
// With no copy listed, taking space on this disk does.
function storeAppInstalled(overview: AppOverview, copies: Copies): boolean | undefined {
  if (copies.here.length > 0) return copies.local !== undefined && copyInstalled(copies.local);
  if (overview.installed === false) return false;
  if (sizeOf(overview) !== undefined) return true;
  return overview.installed === undefined ? undefined : false;
}

// A shortcut's copy says it only when a tool wrote its state there. Without that, taking space on
// the disk or having been played on this device tells, and a shortcut that was added here counts.
// The client marks the other devices' shortcuts too, so its mark alone says nothing.
function shortcutInstalled(overview: AppOverview, copies: Copies) {
  if (onlyElsewhere(copies)) return false;
  const said = copies.local?.installed;
  if (said !== undefined) return said;
  const signs = [overview.sizeOnDisk, overview.lastPlayedHere];
  if (signs.some((sign) => sign !== undefined)) return signs.some((sign) => (sign ?? 0) > 0);
  if (overview.installed !== true) return false;
  return !noneListed(copies) || undefined;
}

function updateWaits(copy: AppCopy): boolean {
  const moving = [copy.bytesToDownload, copy.bytesToStage].some(
    (bytes) => positiveOf(bytes) !== undefined,
  );
  return UPDATE_WAITING.has(statusOf(copy)) || moving;
}

// The account's mark on an app that is not installed here comes from another device. The client
// marks every shortcut, so one counts only where another device alone lists it.
function markedElsewhere(overview: AppOverview, copies: Copies, here: boolean | undefined) {
  if (overview.installed !== true || here === true) return false;
  if (overview.type === SHORTCUT) return onlyElsewhere(copies);
  return copies.others.length > 0 || copies.local === undefined;
}

const installedElsewhere = (overview: AppOverview, copies: Copies, here: boolean | undefined) =>
  copies.others.some((copy) => copyInstalled(copy) || statusOf(copy) === READY_TO_LAUNCH) ||
  markedElsewhere(overview, copies, here);

// An installed app can read as ready while its update still sits in this device's queue.
function updatePending(shown: AppCopy | undefined, queued: boolean): boolean | undefined {
  if (shown === undefined) return queued || undefined;
  return updateWaits(shown) || queued;
}

const availableHere = (local: AppCopy | undefined, desktop: boolean) =>
  local?.availableHere ?? (desktop ? false : undefined);

const installedHere = (overview: AppOverview, copies: Copies) =>
  overview.type === SHORTCUT
    ? shortcutInstalled(overview, copies)
    : storeAppInstalled(overview, copies);

function updateState(appId: number, pending: boolean | undefined, listing: Listing) {
  const updateScheduled = pending || listing.listsScheduled ? listing.scheduled(appId) : undefined;
  return { updatePending: updateScheduled ? false : pending, updateScheduled };
}

function installState(overview: AppOverview, listing: Listing) {
  const copies = copiesOf(overview);
  const shown = copies.local ?? copies.here[0];
  const known = listing.shortcutsKnown || overview.type !== SHORTCUT || onlyElsewhere(copies);
  const installed = known ? installedHere(overview, copies) : undefined;
  const queued = installed === true && listing.downloading.has(overview.appId);
  return {
    installed,
    installedElsewhere: installedElsewhere(overview, copies, installed),
    ...updateState(overview.appId, updatePending(shown, queued), listing),
    displayStatus: known ? positiveOf(shown?.displayStatus) : undefined,
    availableHere: availableHere(copies.local, listing.desktop),
  };
}

// The rating the client names for the device, else that device's two bits of the packed ratings.
function levelOf(own: number | undefined, packed: number | undefined, shift: number) {
  return own ?? (packed === undefined ? undefined : (packed >> shift) & 3);
}

const ratingsOf = (overview: AppOverview) =>
  overview.type === SHORTCUT && noneListed(copiesOf(overview)) ? EARLY_RATINGS : RATINGS;

function ratings(overview: AppOverview) {
  const packed = overview.compatibilityPacked;
  const names = ratingsOf(overview);
  const named = (level: number | undefined) => (level === undefined ? undefined : names[level]);
  return {
    deckCompatibility: named(levelOf(overview.deckCompatibility, packed, 0)),
    steamosCompatibility: named(levelOf(overview.steamOsCompatibility, packed, 4)),
    machineCompatibility: named(levelOf(undefined, packed, 6)),
    frameCompatibility: named(levelOf(undefined, packed, 8)),
    controllerSupport: CONTROLLER[overview.controllerSupport ?? -1],
  };
}

const times = (overview: AppOverview) => ({
  playtimeMinutes: numberOf(overview.minutesPlayed),
  playtimeTwoWeeksMinutes: numberOf(overview.minutesPlayedTwoWeeks),
  lastPlayed: timeOf(overview.lastPlayed),
  purchased: timeOf(overview.purchased),
  recentActivity: timeOf(overview.recentActivity),
  released: timeOf(overview.originalRelease) ?? timeOf(overview.steamRelease),
});

const one = (name: string | undefined) => {
  const text = textOf(name);
  return text === undefined ? undefined : [text];
};

function flags(overview: AppOverview, listing: Listing) {
  const { appId } = overview;
  const details = listing.details(appId);
  return {
    favorite: listing.favorites.has(appId),
    hidden: overview.visible === false || listing.hidden(appId),
    private: listing.private(appId),
    cloudSaves: overview.cloudAvailable,
    familyShared: overview.borrowed,
    // The client lists it, so the account has it: as a purchase, a loan or a shortcut.
    owned: true,
    sizeOnDiskBytes: sizeOf(overview),
    metacritic: numberOf(overview.metacriticScore),
    reviewPercent: positiveOf(overview.reviewPercentage),
    developers: one(details?.developer),
    publishers: one(details?.publisher),
  };
}

/** The app an overview describes, or none for an entry without an id or a name. */
export function appOf(overview: AppOverview, listing: Listing): LibraryApp | undefined {
  const appId = positiveOf(overview.appId);
  const name = textOf(overview.name);
  if (appId === undefined || name === undefined) return undefined;
  const shortcut = overview.type === SHORTCUT;
  return held({
    appId,
    name,
    sortAs: textOf(overview.sortAs),
    kind: kindOf(overview.type),
    ...installState(overview, listing),
    ...flags(overview, listing),
    ...ratings(overview),
    ...times(overview),
    ...listing.store(overview),
    ...listing.beside(appId, shortcut),
  });
}
