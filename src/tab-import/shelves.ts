// An account entry's tabs as shelves, in the tab row's order: a native tab as the library tab the
// shelves resolve, a custom one as a filter shelf over its app types and its filters. The plan
// says, shelf by shelf, what did not come over as it was.
import type { Entry, ReadFile, Tab, Uncarried } from "./file";
import {
  folded,
  filter,
  groupOf,
  NOTHING,
  type Note,
  type Piece,
  type Walk,
  type World,
} from "./filters";

type Doc = Readonly<Record<string, unknown>>;

export type ShelfState = "shown" | "hidden" | "off";

export interface Planned {
  readonly id: string;
  readonly title: string;
  readonly state: ShelfState;
  /** The shelf as the settings document keeps it. */
  readonly shelf: Doc;
  readonly notes: readonly Note[];
}

export interface Plan {
  readonly shelves: readonly Planned[];
  /** The file's lines: the tabs skipped and the options not carried. */
  readonly notes: readonly Note[];
}

export interface PlanWorld extends World {
  readonly random: () => number;
  /** The shelf ids already in use. */
  readonly taken: ReadonlySet<string>;
}

// The library tabs the shelves resolve here, by the client's id for them.
const NATIVE: Readonly<Record<string, string>> = {
  AllGames: "all",
  Installed: "installed",
  Favorites: "favorites",
  GreatOnDeck: "great_on_deck",
  ReadyToPlay: "ready_to_play",
  GreatOnMachine: "great_on_machine",
  GreatOnFrame: "great_on_frame",
  SteamOSCompatible: "steamos_compatible",
  DesktopApps: "nonsteam",
  Soundtracks: "soundtracks",
  Xbox: "controller_friendly",
  PS4: "dualshock",
  PS5: "dualsense",
};

// Why a native tab with no shelf source here was skipped, when there is more to say.
const SKIPPED: Readonly<Record<string, string>> = {
  Collections: "tab_import_skipped_collections",
  RemotePlay: "tab_import_skipped_remote_play",
};

// The client's games are its own kind of app with the demos, the betas and the shortcuts folded
// in; software and soundtracks are kinds of their own.
const KINDS: readonly (readonly [number, readonly string[]])[] = [
  [1, ["game", "demo", "beta", "shortcut"]],
  [2, ["software"]],
  [8192, ["soundtrack"]],
];
const HIDDEN_IN = 16;
const GAMES = 1;

const SORTS: Readonly<Record<number, string>> = { 6: "release_date" };
const NO_SORT = -1;

const UNCARRIED_NOTES: Readonly<Record<Uncarried, string>> = {
  profiles: "tab_import_profiles",
  shared: "tab_import_shared",
  flattened: "tab_import_flattened",
  tagAdjustments: "tab_import_tag_adjustments",
};

// The look a new shelf starts with in the editor.
const NEW_SHELF = {
  limit: 20,
  matchNativeSize: false,
  highlightFirst: false,
  highlightAll: false,
  hideStatusLine: false,
  hideNewBadge: false,
  hideDiscountBadge: false,
  hideCompatIcons: false,
  hideNonSteamBadge: false,
  hideShelfTitle: false,
  hideGameNames: false,
  hideInstallIndicator: false,
  hideSeeMore: false,
  hideRefreshCard: false,
};

/** Shown tabs by position, ties in file order, then the hidden ones in file order. */
function ordered(tabs: readonly Tab[]): Tab[] {
  const shown = tabs.filter((t) => t.position >= 0).sort((a, b) => a.position - b.position);
  return [...shown, ...tabs.filter((t) => t.position < 0)];
}

function startOf(categories: number): Piece[] {
  const kinds = KINDS.filter(([bit]) => (categories & bit) !== 0).flatMap(([, names]) => names);
  const kind = kinds.length > 0 ? filter("shortcutType", { kinds }) : NOTHING;
  return (categories & HIDDEN_IN) !== 0 ? [kind] : [filter("hidden", { mode: "exclude" }), kind];
}

function customSource(tab: Tab, walk: Walk): { source: Doc; nothing: boolean } {
  if (tab.categories === undefined) walk.notes.push({ key: "tab_import_no_kinds" });
  const own = groupOf(tab.filtersMode, tab.filters, 0, walk);
  const piece = folded("all", [...startOf(tab.categories ?? GAMES), own]);
  if (!("tree" in piece)) return { source: { type: "filter", filter: {} }, nothing: true };
  return { source: { type: "filter", filter: { condition: piece.tree } }, nothing: false };
}

function sortOf(tab: Tab, notes: Note[]): string | undefined {
  if (tab.sort === undefined || tab.sort === NO_SORT) return undefined;
  const sort = SORTS[tab.sort];
  if (!sort) notes.push({ key: "tab_import_sort" });
  return sort;
}

function optionsOf(tab: Tab, notes: Note[]): Doc {
  const options: Record<string, unknown> = {};
  const sort = sortOf(tab, notes);
  if (sort) options.sort = sort;
  if (tab.autoHide) {
    options.autoCollapseWhenEmpty = true;
    notes.push({ key: "tab_import_collapse" });
  }
  return options;
}

function freshId(world: PlanWorld, used: Set<string>): string {
  let id = "";
  do id = `s_${Math.floor(world.random() * 0x100000000).toString(16).padStart(8, "0")}`;
  while (used.has(id));
  used.add(id);
  return id;
}

interface Shaped {
  readonly source: Doc;
  readonly nothing: boolean;
}

function planned(tab: Tab, shaped: Shaped, notes: Note[], id: string): Planned {
  if (shaped.nothing) notes.push({ key: "tab_import_nothing" });
  const state: ShelfState = shaped.nothing ? "off" : tab.position < 0 ? "hidden" : "shown";
  const options = optionsOf(tab, notes);
  const shelf = { id, title: tab.title, enabled: !shaped.nothing, hidden: tab.position < 0 };
  return { id, title: tab.title, state, notes, shelf: { ...shelf, ...NEW_SHELF, source: shaped.source, ...options } };
}

function shapeOf(tab: Tab, walk: Walk, skipped: Note[]): Shaped | undefined {
  if (tab.filters) return customSource(tab, walk);
  const native = NATIVE[tab.id];
  if (native) return { source: { type: "tab", tab: native }, nothing: false };
  skipped.push({ key: SKIPPED[tab.id] ?? "tab_import_skipped", values: { title: tab.title } });
  return undefined;
}

// The plugin's own collections of the file's other accounts, to say whose a missing one is.
const othersOf = (entry: Entry, file: ReadFile) =>
  file.entries
    .filter((other) => other !== entry)
    .map((other) => ({ account: other.account ?? "", collections: other.localCollections }));

function unusedNotes(entry: Entry, copied: ReadonlySet<string>): Note[] {
  const count = entry.localCollections.filter((c) => !copied.has(c.id)).length;
  return count > 0 ? [{ key: "tab_import_local_unused", values: { count: String(count) } }] : [];
}

/** The entry's tabs as the shelves an import would create, with the report. */
export function planOf(entry: Entry, file: ReadFile, world: PlanWorld): Plan {
  const used = new Set(world.taken);
  const skipped: Note[] = [];
  const copied = new Set<string>();
  const otherAccounts = othersOf(entry, file);
  const own = { ...world, localCollections: entry.localCollections, otherAccounts };
  const shelves = ordered(entry.tabs).flatMap((tab) => {
    const notes: Note[] = [];
    const shaped = shapeOf(tab, { world: own, notes, copied }, skipped);
    return shaped ? [planned(tab, shaped, notes, freshId(world, used))] : [];
  });
  const uncarried = file.uncarried.map((name) => ({ key: UNCARRIED_NOTES[name] }));
  return { shelves, notes: [...skipped, ...unusedNotes(entry, copied), ...uncarried] };
}
