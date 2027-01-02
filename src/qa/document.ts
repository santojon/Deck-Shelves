// The settings a development build shows in place of the user's, flag by flag. Each change starts
// from what the backend read, so the flags combine; nothing here is ever written back.
import { withSampleAlerts } from "@deck-shelves/core/reference";
import type { QaFlags } from "./flags";
import { LONG_ROW, longRowCount } from "./long-row";
import { withWidgets } from "./widgets";

type Doc = Record<string, unknown>;

const filter = (name: string, negate = false) => ({
  type: "filter",
  filter: { condition: negate ? { filter: name, negate } : { filter: name } },
});

const shelf = (id: string, title: string, source: Doc, more: Doc = {}): Doc => ({
  id: `qa-${id}`,
  title,
  enabled: true,
  source,
  sort: "alphabetical",
  limit: 20,
  ...more,
});

const TEST_SHELVES: readonly Doc[] = [
  shelf("installed", "Installed", filter("installed")),
  shelf("not-installed", "Not installed", filter("installed", true)),
  shelf("favorites", "Favorites", filter("favorites")),
  shelf("recent", "Played lately", filter("playedOnce"), { sort: "recent" }),
  shelf("new", "New in the library", filter("isNew")),
  shelf("other", "Outside the store", filter("nonSteam")),
];

const HIDDEN = shelf("hidden", "Hidden shelf", filter("installed"), { hidden: true });

const smart = (id: string, title: string, mode: string, more: Doc = {}): Doc => ({
  id: `qa-${id}`,
  title,
  enabled: true,
  mode,
  ...more,
});

const SMART_SHELVES: readonly Doc[] = [
  smart("quick", "Quick play", "quick_play"),
  smart("roulette", "Roulette", "random_pick"),
  smart("recently-played", "Recently played", "recently_played"),
  smart("spare-time", "Spare time", "spare_time"),
];

const SAVED_FILTERS: readonly Doc[] = [
  { id: "qa-installed", name: "Installed games", group: { mode: "all", conditions: [] } },
  {
    id: "qa-favorites",
    name: "Favorites not installed",
    group: {
      mode: "all",
      conditions: [{ filter: "favorites" }, { filter: "installed", negate: true }],
    },
  },
];

const SOURCES = [filter("installed"), filter("installed", true), filter("favorites"), filter("nonSteam")];
const MODES = ["quick_play", "random_pick", "recently_played", "spare_time", "daily_pick", "time_of_day"];
const SORTS = ["alphabetical", "recent"];

const stressShelf = (_: unknown, i: number) =>
  shelf(`stress-${i + 1}`, `Stress ${i + 1}`, SOURCES[i % SOURCES.length] ?? {}, {
    sort: SORTS[i % SORTS.length],
    limit: 50,
    hidden: i % 10 === 9,
  });

const stressSmart = (_: unknown, i: number) =>
  smart(`stress-smart-${i + 1}`, `Stress smart ${i + 1}`, MODES[i % MODES.length] ?? "quick_play", {
    limit: 50,
  });

const longShelf = (count: number): Doc =>
  shelf("long-row", "Long row", { type: "collection", collectionId: LONG_ROW }, { limit: count });

const listOf = (value: unknown): Doc[] => (Array.isArray(value) ? value : []);

// Fixtures add to what is there, so the flags of several scenarios can share one build.
const added = (key: string, items: readonly Doc[]) => (doc: Doc) => ({
  ...doc,
  [key]: [...listOf(doc[key]).filter((had) => !items.some((item) => item.id === had.id)), ...items],
});

const withTestShelves = (doc: Doc): Doc =>
  listOf(doc.shelves).some(isTestShelf) ? doc : added("shelves", TEST_SHELVES)(doc);

const isTestShelf = (value: unknown) =>
  typeof value === "object" && value !== null && String((value as Doc).id).startsWith("qa-");

const shelvesWith = (fields: Doc) => (doc: Doc) => ({ ...withTestShelves(doc), ...fields });

const NATIVE_AREAS = ["quick-settings"];

const LEVELS: Readonly<Record<string, Doc>> = {
  light: { lightModeEnabled: true, advancedModeEnabled: false },
  normal: { lightModeEnabled: false, advancedModeEnabled: false },
  advanced: { lightModeEnabled: false, advancedModeEnabled: true },
};

export const SHOWCASE_IDLE_S = 599;

// Search and the side nav open by their default combination, so a binding the user changed or
// turned off is put back for the session. The screensaver starts after a second idle; the
// showcase's idle is one no other timer uses, which the clock of the build cuts to a second.
const OVERLAYS: Readonly<Record<string, { action?: string; on: Doc }>> = {
  search: { action: "navSearch", on: { contextSearchEnabled: true } },
  nav: { action: "navSideNav", on: { sideNavEnabled: true } },
  screensaver: { on: { screensaverShelvesEnabled: true, screensaverStartAfterSeconds: 1 } },
  showcase: { on: { showcaseModeEnabled: true, showcaseStartAfterSeconds: SHOWCASE_IDLE_S } },
};

const recordOf = (value: unknown): Doc => (typeof value === "object" && value !== null ? (value as Doc) : {});

function defaultBinding(doc: Doc, action: string | undefined): Doc {
  if (!action) return {};
  const { [action]: _changed, ...bindings } = recordOf(doc.buttonBindings);
  const off = Array.isArray(doc.buttonBindingsDisabled) ? doc.buttonBindingsDisabled : [];
  return { buttonBindings: bindings, buttonBindingsDisabled: off.filter((name) => name !== action) };
}

function withOverlay(doc: Doc, kind: string): Doc {
  const overlay = OVERLAYS[kind];
  if (!overlay) return doc;
  return {
    ...doc,
    ...overlay.on,
    ...defaultBinding(doc, overlay.action),
    enabled: true,
    lightModeEnabled: false,
  };
}

const CHANGES: Readonly<Record<string, (doc: Doc, value: string) => Doc>> = {
  FRESH_INSTALL: () => ({}),
  FORCE_FIRST_RUN: (doc) => ({ ...doc, enabled: false, shelves: [], smartShelves: [] }),
  WIDGETS: withWidgets,
  ALERTS_FIXTURE: (doc) => withSampleAlerts(doc),
  FORCE_ALL_SHELVES_HIDE_RECENTS: shelvesWith({ hideRecents: true }),
  FORCE_ALL_SHELVES_SHOW_RECENTS: shelvesWith({ hideRecents: false }),
  FORCE_ALL_SHELVES_HIDE_HOME_TABS: shelvesWith({ hideHomeTabs: true }),
  FORCE_ALL_SHELVES_SHOW_HOME_TABS: shelvesWith({ hideHomeTabs: false }),
  FULL_PAGE: shelvesWith({ globalFullPageShelf: true, globalHeroEnabled: false, shelfHeroBackground: false }),
  FORCE_HIDDEN_SHELF: (doc) => added("shelves", [HIDDEN])(withTestShelves(doc)),
  FORCE_REPLACE_FAILED: (doc) => ({ ...withTestShelves(doc), recentsReplaceSource: true }),
  SMART_SHELVES_FIXTURE: (doc) => ({ ...added("smartShelves", SMART_SHELVES)(doc), smartShelvesEnabled: true }),
  SMART_SURPRISE_ME: (doc) => ({ ...doc, smartSurpriseMe: true, smartSurpriseMeCount: 1 }),
  SAVED_FILTERS_FIXTURE: added("savedFilters", SAVED_FILTERS),
  STRESS_FIXTURE: (doc) => ({
    ...added("smartShelves", Array.from({ length: 17 }, stressSmart))(
      added("shelves", Array.from({ length: 30 }, stressShelf))(doc),
    ),
    smartShelvesEnabled: true,
  }),
  LONG_ROW: (doc, count) => ({ ...added("shelves", [longShelf(longRowCount(count))])(doc), enabled: true }),
  SAMPLE_YEAR: (doc) => ({ ...doc, historyEnabled: true }),
  REWIND_DAY: (doc) => ({ ...doc, historyEnabled: true }),
  REWIND_EMPTY: (doc) => ({ ...doc, historyEnabled: true }),
  LEVEL: (doc, level) => ({ ...doc, ...(LEVELS[level] ?? {}) }),
  DEVELOPER: (doc) => ({ ...doc, advancedModeEnabled: true, devModeEnabled: true }),
  OVERLAY: withOverlay,
  NATIVE_SECTIONS: (doc) => ({
    ...doc,
    nativeIntegrationsEnabled: true,
    nativeIntegrationAreas: NATIVE_AREAS,
    nativeIntegrationsConsented: NATIVE_AREAS,
  }),
};

// The flags apply in this order: a fresh install or a first run starts the list, then come the
// widgets, which have a Home of their own, and the sample alerts, which bring their shelves and
// filters, before the fixtures that add to them.
const ORDER = Object.keys(CHANGES);

/** The settings shown for `read`, the backend's answer, under `flags`. */
export function qaDocument(read: unknown, flags: QaFlags): Doc {
  const raw = typeof read === "object" && read !== null && "state" in read ? read.state : read;
  const start: Doc = typeof raw === "object" && raw !== null ? { ...(raw as Doc) } : {};
  return ORDER.reduce((doc, name) => {
    const value = flags[name];
    return value === undefined ? doc : (CHANGES[name]?.(doc, value) ?? doc);
  }, start);
}
