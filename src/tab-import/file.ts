// The tab plugin's settings file in one shape, whichever of its releases wrote it: the account
// entries and their tabs, and the options of the file that do not come over. Nothing here maps a
// tab to a shelf.
import { numberOf, textOf } from "../client/values";
import { isObject, memberOf } from "../ports/shape";

export interface Tab {
  readonly id: string;
  readonly title: string;
  readonly position: number;
  /** A custom tab's filters; a native tab has none. */
  readonly filters?: readonly unknown[];
  readonly filtersMode?: unknown;
  readonly categories?: number;
  readonly sort?: number;
  readonly autoHide: boolean;
}

/** A list of apps the plugin keeps on the device for one account, apart from the client's
 *  collections. */
export interface LocalCollection {
  readonly id: string;
  readonly name: string;
  readonly apps: readonly number[];
}

export interface Entry {
  /** The account's 32-bit number, as the file keys it; none for a file with tabs at the top. */
  readonly account?: string;
  readonly tabs: readonly Tab[];
  readonly localCollections: readonly LocalCollection[];
}

/** An option of the file that does not come over, named once per file. */
export type Uncarried = "profiles" | "shared" | "flattened" | "tagAdjustments";

export type TabFile =
  | { readonly kind: "refused"; readonly reason: "not-json" | "no-tabs" }
  | {
      readonly kind: "read";
      readonly entries: readonly Entry[];
      readonly uncarried: readonly Uncarried[];
    };

export type ReadFile = Extract<TabFile, { kind: "read" }>;

/** The entry to import, or the entries to offer when the account has none. */
export type EntryChoice =
  | { readonly entry: Entry }
  | { readonly choices: readonly { readonly account: string; readonly tabs: number }[] };

// The id the client's Deck tab has had in earlier releases of the file.
const EARLIER_IDS: Readonly<Record<string, string>> = { DeckGames: "GreatOnDeck" };

const UNCARRIED: readonly (readonly [Uncarried, string])[] = [
  ["profiles", "tabProfiles"],
  ["shared", "visibleToOthers"],
  ["flattened", "flattenGroups"],
  ["tagAdjustments", "tag_overrides"],
];

const NOT_JSON = Symbol("not JSON");

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return NOT_JSON;
  }
}

const filled = (value: unknown): boolean =>
  value === true ||
  (Array.isArray(value) ? value.length > 0 : isObject(value) && Object.keys(value).length > 0);

/** A list the file keeps as an object by id, or as an array. */
const keyed = (value: unknown): [string, unknown][] =>
  Array.isArray(value) ? value.map((item, i) => [String(i), item]) : Object.entries(value ?? {});

// Earlier releases said only whether hidden games were in: all of them, or the games alone.
function categoriesOf(raw: object): number | undefined {
  const given = numberOf(memberOf(raw, "categoriesToInclude"));
  if (given !== undefined) return given;
  const hidden = memberOf(raw, "includesHidden");
  return typeof hidden === "boolean" ? (hidden ? 17 : 1) : undefined;
}

function idOf(key: string, raw: object): string {
  const id = textOf(memberOf(raw, "id")) ?? key;
  return EARLIER_IDS[id] ?? id;
}

function tabOf([key, raw]: [string, unknown]): Tab[] {
  if (!isObject(raw)) return [];
  const id = idOf(key, raw);
  const filters = memberOf(raw, "filters");
  return [
    {
      id,
      title: textOf(memberOf(raw, "title")) ?? id,
      position: numberOf(memberOf(raw, "position")) ?? -1,
      filters: Array.isArray(filters) ? filters : undefined,
      filtersMode: memberOf(raw, "filtersMode"),
      categories: categoriesOf(raw),
      sort: numberOf(memberOf(raw, "sortByOverride")),
      autoHide: memberOf(raw, "autoHide") === true,
    },
  ];
}

const tabsIn = (raw: unknown): Tab[] => keyed(memberOf(raw, "tabs")).flatMap(tabOf);

const appsOf = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((app): app is number => Number.isInteger(app)) : [];

function localOf([id, raw]: [string, unknown]): LocalCollection[] {
  if (!isObject(raw)) return [];
  return [{ id, name: textOf(memberOf(raw, "name")) ?? "", apps: appsOf(memberOf(raw, "apps")) }];
}

const localIn = (raw: unknown): LocalCollection[] =>
  Object.entries(memberOf(raw, "local_collections") ?? {}).flatMap(localOf);

const entryOf = (raw: object, account?: string): Entry => ({
  account,
  tabs: tabsIn(raw),
  localCollections: localIn(raw),
});

function entriesOf(doc: object): Entry[] | undefined {
  const users = memberOf(doc, "usersDict");
  if (isObject(users))
    return Object.entries(users).flatMap(([account, raw]) =>
      isObject(raw) ? [entryOf(raw, account)] : [],
    );
  return isObject(memberOf(doc, "tabs")) ? [entryOf(doc)] : undefined;
}

// Every place an option may sit in: the file, each account entry and each tab.
function placesIn(doc: object): unknown[] {
  const entries = keyed(memberOf(doc, "usersDict")).map(([, raw]) => raw);
  const tabs = [doc, ...entries].flatMap((raw) => keyed(memberOf(raw, "tabs")).map(([, t]) => t));
  return [doc, ...entries, ...tabs];
}

const uncarriedIn = (places: readonly unknown[]): Uncarried[] =>
  UNCARRIED.filter(([, key]) => places.some((place) => filled(memberOf(place, key)))).map(
    ([name]) => name,
  );

/** The file's text read into its account entries, or refused with the reason. */
export function readTabFile(text: string): TabFile {
  const doc = parsed(text);
  if (doc === NOT_JSON) return { kind: "refused", reason: "not-json" };
  if (!isObject(doc) || Array.isArray(doc)) return { kind: "refused", reason: "no-tabs" };
  const entries = entriesOf(doc);
  if (!entries) return { kind: "refused", reason: "no-tabs" };
  return { kind: "read", entries, uncarried: uncarriedIn(placesIn(doc)) };
}

const STEAM_ID = /^\d{17}$/;

/** The 32-bit account number the file keys an account by: the low bits of its SteamID64. */
export const accountNumber = (steamId64: string): string | undefined =>
  STEAM_ID.test(steamId64) ? String(BigInt(steamId64) & 0xffffffffn) : undefined;

/** The signed-in account's entry, or the file's only entry without an account; else the others. */
export function entryFor(file: ReadFile, steamId64: string | undefined): EntryChoice {
  const number = steamId64 === undefined ? undefined : accountNumber(steamId64);
  const entry = file.entries.find((e) => e.account === undefined || e.account === number);
  if (entry) return { entry };
  return { choices: file.entries.map((e) => ({ account: e.account ?? "", tabs: e.tabs.length })) };
}
