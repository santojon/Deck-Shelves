// A tab's filters as the shelves' conditions: each of the tab plugin's filter types as the
// condition that keeps the same games, or the nearest one, with a note for whatever did not come
// over as it was. A filter that keeps every game or none is a constant, folded into its group.
import type { ConditionGroup, FilterCondition } from "@deck-shelves/core";
import { numberOf, textOf } from "../client/values";
import { isObject, memberOf } from "../ports/shape";
import type { LocalCollection } from "./file";

export type Tree = FilterCondition | ConditionGroup;
export type Constant = "everything" | "nothing";

/** A mapped filter: a condition, a constant, or left out. */
export type Piece =
  | { readonly tree: Tree }
  | { readonly constant: Constant }
  | { readonly left: true };

/** A report line: a key of the edition's texts and its values. */
export interface Note {
  readonly key: string;
  readonly values?: Readonly<Record<string, string>>;
}

export interface World {
  /** The import's time, in milliseconds. */
  readonly now: number;
  readonly collections: readonly { readonly id: string; readonly name: string }[];
  /** The plugin's own collections of the account imported. */
  readonly localCollections?: readonly LocalCollection[];
  /** The plugin's own collections of the file's other accounts, by account number. */
  readonly otherAccounts?: readonly {
    readonly account: string;
    readonly collections: readonly LocalCollection[];
  }[];
}

export interface Walk {
  readonly world: World;
  /** Where the lines of what did not come over as it was go. */
  readonly notes: Note[];
  /** The ids of the plugin's own collections a filter copied. */
  readonly copied?: Set<string>;
}

type Params = Readonly<Record<string, unknown>>;
type Rule = (params: Params, world: World) => Piece;
type Match = "all" | "any";

export const EVERYTHING: Piece = { constant: "everything" };
export const NOTHING: Piece = { constant: "nothing" };
const LEFT: Piece = { left: true };
const DAY = 86_400_000;

const node = (name: string, options?: Params): Tree =>
  options ? { filter: name, options } : { filter: name };

export const filter = (name: string, options?: Params): Piece => ({ tree: node(name, options) });

export const group = (match: Match, conditions: readonly Tree[]): Piece => ({
  tree: { match, conditions },
});

function flip(tree: Tree): Tree {
  if (!tree.negate) return { ...tree, negate: true };
  return Object.fromEntries(Object.entries(tree).filter(([key]) => key !== "negate")) as Tree;
}

export function negated(piece: Piece): Piece {
  if ("tree" in piece) return { tree: flip(piece.tree) };
  if ("constant" in piece) return piece.constant === "everything" ? NOTHING : EVERYTHING;
  return piece;
}

const when = (negate: boolean, piece: Piece): Piece => (negate ? negated(piece) : piece);

const boundOf = (p: Params) =>
  p.condition === "above" || p.condition === "below" ? p.condition : undefined;

const matchOf = (mode: unknown): Match => (mode === "or" ? "any" : "all");

const anyAll = (mode: unknown) => (mode === "and" ? "all" : "any");

/** Whole numbers, as the file keeps app ids and features, numbers or their text. */
function wholeNumbers(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const read = value.map((v) => numberOf(typeof v === "string" ? Number(v) : v));
  return read.filter((n): n is number => n !== undefined && Number.isInteger(n));
}

// The file keeps each friend as an account number, or as a name and that number.
const friendIds = (value: unknown): number[] =>
  wholeNumbers(Array.isArray(value) ? value.map((f) => memberOf(f, "steamid") ?? f) : []);

function listed(name: string, option: string, values: readonly unknown[], mode: unknown): Piece {
  return values.length === 0 ? EVERYTHING : filter(name, { [option]: values, mode: anyAll(mode) });
}

function appList(games: unknown, keep: boolean): Piece {
  const appIds = wholeNumbers(games);
  if (appIds.length === 0) return keep ? NOTHING : EVERYTHING;
  return when(!keep, filter("appIdList", { appIds }));
}

const RATINGS = ["unknown", "unsupported", "playable", "verified"];

const rating =
  (name: string): Rule =>
  (p) => {
    const level = RATINGS[numberOf(p.category) ?? -1];
    return level ? filter(name, { levels: [level] }) : LEFT;
  };

function achievementRange(bound: "above" | "below", threshold: number, percent: boolean) {
  if (bound === "below") return { min: 0, max: threshold };
  return percent ? { min: threshold, max: 100 } : { min: threshold };
}

const ACHIEVEMENT_TYPES: Readonly<Record<string, string>> = {
  percent: "achievementPercentRange",
  count: "achievements",
};

const achievements: Rule = (p) => {
  const threshold = numberOf(p.threshold);
  const bound = boundOf(p);
  const name = ACHIEVEMENT_TYPES[textOf(p.thresholdType) ?? ""];
  if (threshold === undefined || !bound || !name) return LEFT;
  return filter(name, achievementRange(bound, threshold, p.thresholdType === "percent"));
};

const collectionId = (value: unknown): string | undefined =>
  textOf(value) ?? (typeof value === "number" ? String(value) : undefined);

// The collection by its id; when the library has none of that id, the one named the same.
const collection: Rule = (p, world) => {
  const id = collectionId(p.id);
  const held = world.collections.some((c) => c.id === id);
  const chosen = held ? id : (world.collections.find((c) => c.name === p.name)?.id ?? id);
  return chosen === undefined ? LEFT : filter("collection", { collectionId: chosen });
};

const LOCAL_COLLECTION = "local collection";

const localOf = (p: Params, own: readonly LocalCollection[]) =>
  own.find((c) => c.id === p.id) ?? own.find((c) => c.name === p.name);

// A collection the account does not have matches no game; the plugin's file may say whose it is.
function missingLocal(p: Params, walk: Walk): Piece {
  const name = textOf(p.name) ?? textOf(p.id) ?? "";
  const holder = walk.world.otherAccounts?.find((a) => a.collections.some((c) => c.id === p.id));
  walk.notes.push(
    holder
      ? { key: "tab_import_local_other", values: { name, account: holder.account } }
      : { key: "tab_import_local_missing", values: { name } },
  );
  return NOTHING;
}

// The plugin's own collection by its id, else the one named the same, as its apps today.
function localCollection(p: Params, walk: Walk): Piece {
  const found = localOf(p, walk.world.localCollections ?? []);
  if (!found) return missingLocal(p, walk);
  walk.copied?.add(found.id);
  walk.notes.push({ key: "tab_import_local_copy", values: { name: found.name } });
  return appList(found.apps, true);
}

const installFolder: Rule = (p) => {
  const drive = textOf(p.driveName);
  if (drive === undefined) return LEFT;
  return filter("libraryLocation", {
    category: drive.startsWith("/run/media") ? "external" : "internal",
  });
};

function nextPeriod(year: number, month?: number, day?: number): Date {
  if (day !== undefined) return new Date(year, (month ?? 1) - 1, day + 1);
  if (month !== undefined) return new Date(year, month, 1);
  return new Date(year + 1, 0, 1);
}

/** A year, a month or a day of the file: its first moment, or its last second for `end`. A number
 *  is a time in seconds, as earlier releases kept it. */
function periodEdge(date: unknown, end: boolean): number | undefined {
  if (typeof date === "number") return date * 1000;
  const year = numberOf(memberOf(date, "year"));
  if (year === undefined) return undefined;
  const month = numberOf(memberOf(date, "month"));
  const day = numberOf(memberOf(date, "day"));
  if (end) return nextPeriod(year, month, day).getTime() - 1000;
  return new Date(year, (month ?? 1) - 1, day ?? 1).getTime();
}

/** The day that many days before `now`, from its first moment, or to its last second. */
function dayEdge(daysAgo: number, end: boolean, now: number): number {
  const at = new Date(now - daysAgo * DAY);
  const start = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
  return end ? new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime() - 1000 : start;
}

const hasDate = (p: Params) => p.date !== undefined && p.date !== null;

// The date before the days ago, as the file's own order reads them.
function edgeOf(p: Params, end: boolean, now: number): number | undefined {
  if (hasDate(p)) return periodEdge(p.date, end);
  const days = numberOf(p.daysAgo);
  return days === undefined ? undefined : dayEdge(days, end, now);
}

function windowOf(p: Params, now: number): Params | undefined {
  const bound = boundOf(p);
  const at = bound === undefined ? undefined : edgeOf(p, bound === "below", now);
  if (at === undefined) return undefined;
  return { op: bound === "below" ? "before" : "after", ts: Math.floor(at / 1000) };
}

function withUnknown(name: string, window: Params | undefined): Piece {
  const unknown = node(name, { op: "unknown" });
  return window ? group("any", [node(name, window), unknown]) : { tree: unknown };
}

// `isUnknown` speaks only for the apps without the date.
function datedPiece(name: string, p: Params, now: number): Piece {
  const window = windowOf(p, now);
  if (p.isUnknown === true) return withUnknown(name, window);
  return window ? filter(name, window) : LEFT;
}

const dated =
  (name: string): Rule =>
  (p, world) =>
    datedPiece(name, p, world.now);

function playedDays(p: Params, now: number): number | undefined {
  if (!hasDate(p)) {
    const days = numberOf(p.daysAgo);
    return days === undefined ? undefined : Math.max(1, Math.round(days));
  }
  const edge = periodEdge(p.date, p.condition === "below");
  return edge === undefined ? undefined : Math.max(1, Math.ceil((now - edge) / DAY));
}

const lastPlayed: Rule = (p, world) => {
  const bound = boundOf(p);
  const days = playedDays(p, world.now);
  if (!bound || days === undefined) return LEFT;
  return filter(bound === "above" ? "playedWithinDays" : "neglected", { days });
};

const platform: Rule = (p) => {
  if (p.platform === "steam") return negated(filter("nonSteam"));
  return p.platform === "nonSteam" ? filter("nonSteam") : LEFT;
};

function compiles(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

const regex: Rule = (p) => {
  if (typeof p.regex !== "string") return NOTHING;
  if (p.regex === "") return EVERYTHING;
  return compiles(p.regex) ? filter("nameRegex", { pattern: p.regex }) : LEFT;
};

const REVIEW_SOURCES: Readonly<Record<string, string>> = {
  metacritic: "metacritic",
  steam: "steam",
  steampercent: "steam",
};

const reviewScore: Rule = (p) => {
  const value = numberOf(p.scoreThreshold);
  const bound = boundOf(p);
  const source = REVIEW_SOURCES[textOf(p.type) ?? "metacritic"];
  if (value === undefined || !bound || !source) return LEFT;
  return filter("reviewScore", { value, op: bound === "above" ? ">=" : "<=", source });
};

const sizeOnDisk: Rule = (p) => {
  const gb = numberOf(p.gbThreshold);
  const bound = boundOf(p);
  if (gb === undefined || !bound) return LEFT;
  return filter("installedSizeRange", { [bound === "above" ? "minMB" : "maxMB"]: gb * 1024 });
};

// A day of play counts as 24 hours of playtime.
const HOURS_PER: Readonly<Record<string, number>> = { minutes: 1 / 60, hours: 1, days: 24 };

const timePlayed: Rule = (p) => {
  const threshold = numberOf(p.timeThreshold);
  const bound = boundOf(p);
  const per = HOURS_PER[textOf(p.units) ?? "minutes"];
  if (threshold === undefined || !bound || per === undefined) return LEFT;
  return filter("playtimeRange", { [bound === "above" ? "minHours" : "maxHours"]: threshold * per });
};

const RULES: Readonly<Record<string, Rule>> = {
  achievements,
  blacklist: (p) => appList(p.games, false),
  collection,
  "coming soon": (p) => when(p.isComingSoon === false, filter("comingSoon")),
  "deck compatibility": rating("deckCompatibility"),
  demo: (p) => when(p.isDemo === false, filter("shortcutType", { kinds: ["demo"] })),
  "family sharing": (p) => when(p.isFamilyShared === false, filter("familySharing")),
  "frame compatibility": rating("frameCompatibility"),
  friends: (p) => {
    const friends = friendIds(p.friends);
    const min = p.mode === "and" ? friends.length : 1;
    return friends.length === 0 ? EVERYTHING : filter("friends", { friends, min });
  },
  "install folder": installFolder,
  installed: (p) => when(p.installed === false, filter("installed")),
  "last played": lastPlayed,
  "machine compatibility": rating("machineCompatibility"),
  platform,
  "purchase date": dated("purchaseDate"),
  regex,
  "release date": dated("releaseDate"),
  "review score": reviewScore,
  "sd card": () => filter("libraryLocation", { category: "external" }),
  "size on disk": sizeOnDisk,
  "steam features": (p) => listed("storeCategory", "ids", wholeNumbers(p.features), p.mode),
  "steamos compatibility": rating("steamosCompatibility"),
  streamable: (p) => when(p.isStreamable === false, filter("remotePlayLocation", { mode: "remote" })),
  tags: (p) => listed("storeTag", "tags", wholeNumbers(p.tags).map(String), p.mode),
  "time played": timePlayed,
  whitelist: (p) => appList(p.games, true),
};

/** The types that come over as a near condition, by the filter's options. */
const CLOSE: Readonly<Record<string, (p: Params) => boolean>> = {
  "install folder": () => true,
  "last played": () => true,
  platform: (p) => p.platform === "steam",
  regex: () => true,
  "sd card": () => true,
  streamable: () => true,
};

/** The filter types the file's releases write. */
export const MAPPED_TYPES: readonly string[] = [...Object.keys(RULES), LOCAL_COLLECTION, "merge"];

// Earlier releases kept two options under other names.
const EARLIER: Readonly<Record<string, (p: Params) => Params>> = {
  collection: (p) => (p.id === undefined && "collection" in p ? { ...p, id: p.collection } : p),
  achievements: (p) =>
    typeof p.completionPercentage === "number"
      ? { ...p, threshold: p.completionPercentage, thresholdType: "percent" }
      : p,
};

interface Read {
  readonly type: string;
  readonly inverted: boolean;
  readonly params: Params;
}

function readFilter(raw: unknown): Read | undefined {
  const type = textOf(memberOf(raw, "type"));
  if (type === undefined) return undefined;
  const given = memberOf(raw, "params");
  const params: Params = isObject(given) ? given : {};
  return {
    type,
    inverted: memberOf(raw, "inverted") === true,
    params: EARLIER[type]?.(params) ?? params,
  };
}

/** Where a filter sits: its group's join, and how many negations are above that group. */
interface Place {
  readonly match: Match;
  readonly negations: number;
}

// Leaving a filter out of an "all" group shows more games, out of an "any" group fewer; each
// negation above turns that around.
const showsMore = (place: Place) => (place.match === "all") === (place.negations % 2 === 0);

function noted(read: Read, piece: Piece, place: Place, walk: Walk): Piece {
  const values = { type: read.type };
  if ("left" in piece)
    walk.notes.push({ key: showsMore(place) ? "tab_import_left_more" : "tab_import_left_fewer", values });
  if ("tree" in piece && CLOSE[read.type]?.(read.params))
    walk.notes.push({ key: "tab_import_approximate", values });
  return piece;
}

function pieceOf(read: Read, place: Place, walk: Walk): Piece {
  if (read.type === "merge") {
    const negations = place.negations + (read.inverted ? 1 : 0);
    return groupOf(read.params.mode, read.params.filters, negations, walk);
  }
  if (read.type === LOCAL_COLLECTION) return localCollection(read.params, walk);
  const rule = RULES[read.type];
  if (rule) return noted(read, rule(read.params, walk.world), place, walk);
  walk.notes.push({ key: "tab_import_unknown", values: { type: read.type } });
  return LEFT;
}

function mapped(raw: unknown, place: Place, walk: Walk): Piece[] {
  const read = readFilter(raw);
  if (!read) return [];
  return [when(read.inverted, pieceOf(read, place, walk))];
}

const ABSORBING: Readonly<Record<Match, Constant>> = { all: "nothing", any: "everything" };

/** A group's pieces folded: the constant that decides it, or the conditions left. */
export function folded(match: Match, pieces: readonly Piece[]): Piece {
  const absorbing = ABSORBING[match];
  if (pieces.some((p) => "constant" in p && p.constant === absorbing)) return { constant: absorbing };
  const trees = pieces.flatMap((p) => ("tree" in p ? [p.tree] : []));
  if (trees.length === 0) return match === "all" ? EVERYTHING : NOTHING;
  return group(match, trees);
}

/** A list of filters as one group, joined by "all" for `and` or no mode and "any" for `or`. */
export function groupOf(mode: unknown, filters: unknown, negations: number, walk: Walk): Piece {
  const place: Place = { match: matchOf(mode), negations };
  const list = Array.isArray(filters) ? filters : [];
  return folded(place.match, list.flatMap((raw) => mapped(raw, place, walk)));
}
