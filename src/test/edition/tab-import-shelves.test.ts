import { parseSettings } from "@deck-shelves/core";
import { describe, expect, it } from "vitest";
import { type Entry, type ReadFile, readTabFile } from "../../tab-import/file";
import { type PlanWorld, planOf } from "../../tab-import/shelves";
import { snapshotOf } from "../../tab-import/snapshot";
import { placeTexts } from "../../places/texts";

function counter() {
  let n = 0;
  return () => {
    n += 1;
    return n / 1000;
  };
}

const world = (taken: string[] = []): PlanWorld => ({
  now: new Date(2026, 11, 2).getTime(),
  collections: [],
  random: counter(),
  taken: new Set(taken),
});

function planned(tabs: Record<string, unknown>, extra: Record<string, unknown> = {}, w = world()) {
  const file = readTabFile(JSON.stringify({ ...extra, tabs })) as ReadFile;
  return planOf(file.entries[0] as Entry, file, w);
}

const custom = (position: number, more: Record<string, unknown> = {}) => ({
  title: `Tab ${position}`,
  position,
  categoriesToInclude: 1,
  filters: [{ type: "installed", params: { installed: true } }],
  ...more,
});

const GAMES = { filter: "shortcutType", options: { kinds: ["game", "demo", "beta", "shortcut"] } };
const NO_HIDDEN = { filter: "hidden", options: { mode: "exclude" } };

describe("the tabs' order and state", () => {
  it("puts the shown tabs by position, ties in file order, then the hidden ones in file order", () => {
    const plan = planned({
      a: custom(2, { title: "A" }),
      b: custom(0, { title: "B" }),
      c: custom(0, { title: "C" }),
      d: custom(-1, { title: "D" }),
      e: { title: "E", filters: [] },
    });
    expect(plan.shelves.map((s) => [s.title, s.state])).toEqual([
      ["B", "shown"],
      ["C", "shown"],
      ["A", "shown"],
      ["D", "hidden"],
      ["E", "hidden"],
    ]);
    expect(plan.shelves.map((s) => [s.shelf.enabled, s.shelf.hidden])).toEqual([
      [true, false],
      [true, false],
      [true, false],
      [true, true],
      [true, true],
    ]);
  });

  it("gives each shelf a new id, none of those taken", () => {
    const plan = planned({ a: custom(0), b: custom(1) }, {}, world(["s_00418937"]));
    const ids = plan.shelves.map((s) => s.id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(id).toMatch(/^s_[0-9a-f]{8}$/);
  });
});

describe("native tabs", () => {
  it("become the library tabs the shelves resolve here", () => {
    const plan = planned({
      AllGames: { title: "All", position: 0 },
      Installed: { title: "Installed", position: 1 },
      Favorites: { title: "Favorites", position: 2 },
      GreatOnDeck: { title: "Great on Deck", position: 3 },
      DeckGames: { title: "Old Deck tab", position: 4 },
      ReadyToPlay: { title: "Ready to Play", position: 5 },
      GreatOnMachine: { title: "Machine", position: 6 },
      GreatOnFrame: { title: "Frame", position: 7 },
      SteamOSCompatible: { title: "SteamOS", position: 8 },
      DesktopApps: { title: "Desktop", position: 9 },
      Soundtracks: { title: "Music", position: 10 },
      Xbox: { title: "Controller", position: 11 },
      PS4: { title: "PS4", position: 12 },
      PS5: { title: "PS5", position: 13 },
    });
    expect(plan.shelves.map((s) => s.shelf.source)).toEqual(
      [
        "all",
        "installed",
        "favorites",
        "great_on_deck",
        "great_on_deck",
        "ready_to_play",
        "great_on_machine",
        "great_on_frame",
        "steamos_compatible",
        "nonsteam",
        "soundtracks",
        "controller_friendly",
        "dualshock",
        "dualsense",
      ].map((tab) => ({ type: "tab", tab })),
    );
    expect(plan.notes).toEqual([]);
  });

  it("are skipped and reported when no shelf source matches them", () => {
    const plan = planned({
      Collections: { title: "Collections", position: 0 },
      RemotePlay: { title: "Remote", position: 1 },
      mystery: { title: "Mystery", position: 2 },
      ok: custom(3),
    });
    expect(plan.shelves.map((s) => s.title)).toEqual(["Tab 3"]);
    expect(plan.notes).toEqual([
      { key: "tab_import_skipped_collections", values: { title: "Collections" } },
      { key: "tab_import_skipped_remote_play", values: { title: "Remote" } },
      { key: "tab_import_skipped", values: { title: "Mystery" } },
    ]);
  });
});

const local = (id: string, name: string) => ({
  filters: [{ type: "local collection", params: { id, name } }],
});

describe("the plugin's own collections", () => {
  const usersDict = {
    "42": {
      tabs: {
        couch: custom(0, local("c-1", "Couch")),
        theirs: custom(1, local("c-9", "Theirs")),
      },
      local_collections: {
        "c-1": { name: "Couch", apps: [620] },
        "c-2": { name: "Spare", apps: [730] },
        "c-3": { name: "Spare too", apps: [] },
      },
    },
    "7": { tabs: {}, local_collections: { "c-9": { name: "Theirs", apps: [10] } } },
  };
  const file = readTabFile(JSON.stringify({ usersDict })) as ReadFile;
  const plan = planOf(file.entries.find((e) => e.account === "42") as Entry, file, world());

  it("copy a collection's apps, and leave a shelf off on another account's collection", () => {
    const [couch, theirs] = plan.shelves;
    expect(couch?.state).toBe("shown");
    expect(couch?.notes).toEqual([{ key: "tab_import_local_copy", values: { name: "Couch" } }]);
    expect(theirs?.state).toBe("off");
    expect(theirs?.notes).toEqual([
      { key: "tab_import_local_other", values: { name: "Theirs", account: "7" } },
      { key: "tab_import_nothing" },
    ]);
  });

  it("count the collections no tab uses in the file's lines", () => {
    expect(plan.notes).toEqual([{ key: "tab_import_local_unused", values: { count: "2" } }]);
  });
});

describe("custom tabs", () => {
  const conditionOf = (tab: Record<string, unknown>) => {
    const [shelf] = planned({ t: tab }).shelves;
    const source = shelf?.shelf.source as { filter?: { condition?: unknown } } | undefined;
    return source?.filter?.condition;
  };

  it("join their app types and their filters, by all for and and by any for or", () => {
    const filters = [{ type: "installed", params: {} }];
    const own = (match: string) => ({ match, conditions: [{ filter: "installed" }] });
    expect(conditionOf({ categoriesToInclude: 1, filters, filtersMode: "and" })).toEqual({
      match: "all",
      conditions: [NO_HIDDEN, GAMES, own("all")],
    });
    expect(conditionOf({ categoriesToInclude: 1, filters })).toEqual({
      match: "all",
      conditions: [NO_HIDDEN, GAMES, own("all")],
    });
    expect(conditionOf({ categoriesToInclude: 1, filters, filtersMode: "or" })).toEqual({
      match: "all",
      conditions: [NO_HIDDEN, GAMES, own("any")],
    });
  });

  it("take their app types and hidden games from the categories", () => {
    const start = (categoriesToInclude?: number) =>
      (conditionOf({ categoriesToInclude, filters: [] }) as { conditions: unknown[] } | undefined)
        ?.conditions;
    expect(start(1)).toEqual([NO_HIDDEN, GAMES]);
    expect(start(17)).toEqual([GAMES]);
    expect(start(8211)).toEqual([
      {
        filter: "shortcutType",
        options: { kinds: ["game", "demo", "beta", "shortcut", "software", "soundtrack"] },
      },
    ]);
    expect(start(2)).toEqual([
      NO_HIDDEN,
      { filter: "shortcutType", options: { kinds: ["software"] } },
    ]);
  });

  it("come over as games, reported, without categories", () => {
    const [shelf] = planned({ t: { filters: [] } }).shelves;
    const source = shelf?.shelf.source as
      | { filter?: { condition?: { conditions: unknown[] } } }
      | undefined;
    expect(source?.filter?.condition?.conditions).toEqual([NO_HIDDEN, GAMES]);
    expect(shelf?.notes).toEqual([{ key: "tab_import_no_kinds" }]);
  });

  it("start turned off and reported when they match nothing", () => {
    const empty = planned({
      t: custom(0, { filters: [{ type: "whitelist", params: { games: [] } }] }),
    });
    const noKinds = planned({ t: custom(0, { categoriesToInclude: 16, filters: [] }) });
    for (const plan of [empty, noKinds]) {
      const [shelf] = plan.shelves;
      expect(shelf?.state).toBe("off");
      expect(shelf?.shelf.enabled).toBe(false);
      expect(shelf?.notes).toContainEqual({ key: "tab_import_nothing" });
    }
  });

  it("keep only their starting set when the filters keep everything", () => {
    const tab = custom(0, { filters: [{ type: "blacklist", params: { games: [] } }] });
    expect(conditionOf(tab)).toEqual({ match: "all", conditions: [NO_HIDDEN, GAMES] });
  });
});

describe("the tab options", () => {
  it("keep no sort for none, the release date for 6, and report the others", () => {
    const sorts = [undefined, -1, 6, 3, 11];
    const plan = planned(
      Object.fromEntries(sorts.map((s, i) => [`t${i}`, custom(i, { sortByOverride: s })])),
    );
    expect(plan.shelves.map((s) => s.shelf.sort)).toEqual([
      undefined,
      undefined,
      "release_date",
      undefined,
      undefined,
    ]);
    expect(plan.shelves.map((s) => s.notes)).toEqual([
      [],
      [],
      [],
      [{ key: "tab_import_sort" }],
      [{ key: "tab_import_sort" }],
    ]);
  });

  it("turn hiding when empty into collapsing when empty, reported", () => {
    const [shelf] = planned({ t: custom(0, { autoHide: true }) }).shelves;
    expect(shelf?.shelf.autoCollapseWhenEmpty).toBe(true);
    expect(shelf?.notes).toEqual([{ key: "tab_import_collapse" }]);
  });

  it("report the file's options that do not come over, once each", () => {
    const plan = planned(
      { a: custom(0, { visibleToOthers: true }), b: custom(1, { visibleToOthers: true }) },
      { tabProfiles: { x: {} } },
    );
    expect(plan.notes).toEqual([{ key: "tab_import_profiles" }, { key: "tab_import_shared" }]);
  });
});

describe("the snapshot", () => {
  it("is a valid document of version 3 for the core, with the shelves and nothing of the file's format", () => {
    const plan = planned({
      a: custom(0, { sortByOverride: 6, autoHide: true, flattenGroups: true }),
      Installed: { title: "Installed", position: 1 },
    });
    const snapshot = snapshotOf(plan, placeTexts(undefined).current());
    const { issues } = parseSettings({ schemaVersion: 3, shelves: snapshot.state.shelves });
    expect(issues).toEqual([]);
    const text = JSON.stringify(snapshot.state);
    for (const key of [
      "filtersMode",
      "categoriesToInclude",
      "sortByOverride",
      "autoHide",
      "flattenGroups",
      "usersDict",
    ])
      expect(text).not.toContain(key);
    expect(snapshot.deckShelvesSnapshot).toBe(1);
  });

  it("carries each shelf's report lines and the file's as texts in the user's language", () => {
    const plan = planned({ a: custom(0, { autoHide: true }), b: custom(1) });
    const [first, second] = plan.shelves.map((s) => s.id);
    const said: [string, unknown][] = [];
    const t = (key: string, values?: unknown) => {
      said.push([key, values]);
      return `<${key}>`;
    };
    const snapshot = snapshotOf(plan, t);
    expect(snapshot.state.shelves.map((s) => s.id)).toEqual([first, second]);
    expect(snapshot.report.shelves).toEqual({
      [first ?? ""]: ["<tab_import_collapse>"],
      [second ?? ""]: [],
    });
    expect(snapshot.report.file).toEqual(plan.notes.map((note) => `<${note.key}>`));
    expect(said).toContainEqual(["tab_import_collapse", undefined]);
  });
});
