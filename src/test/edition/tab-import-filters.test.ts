import { describe, expect, it } from "vitest";
import {
  MAPPED_TYPES,
  folded,
  groupOf,
  type Note,
  type Piece,
  type World,
} from "../../tab-import/filters";

const NOW = new Date(2026, 11, 2, 15, 30).getTime();
const WORLD: World = {
  now: NOW,
  collections: [
    { id: "uc-1", name: "Couch" },
    { id: "favorite", name: "Favorites" },
  ],
};

function mapped(filters: unknown[], mode: unknown = "and") {
  const notes: Note[] = [];
  const piece = groupOf(mode, filters, 0, { world: WORLD, notes });
  return { piece, notes };
}

/** The condition one filter of an "all" group comes to. */
function one(type: string, params: Record<string, unknown>, inverted = false): unknown {
  const { piece } = mapped([{ type, inverted, params }]);
  if (!("tree" in piece)) return piece;
  return "conditions" in piece.tree ? piece.tree.conditions[0] : piece.tree;
}

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);
const NOTHING_PIECE = { constant: "nothing" };

describe("each filter type of the tab plugin", () => {
  it("knows the twenty-eight types the file's releases write", () => {
    expect(MAPPED_TYPES).toHaveLength(28);
  });

  it("maps achievements as a percentage range or an unlocked count", () => {
    const above = { threshold: 70, thresholdType: "percent", condition: "above" };
    expect(one("achievements", above)).toEqual({
      filter: "achievementPercentRange",
      options: { min: 70, max: 100 },
    });
    expect(one("achievements", { ...above, condition: "below" })).toEqual({
      filter: "achievementPercentRange",
      options: { min: 0, max: 70 },
    });
    expect(one("achievements", { threshold: 5, thresholdType: "count", condition: "above" })).toEqual({
      filter: "achievements",
      options: { min: 5 },
    });
    expect(one("achievements", { completionPercentage: 50, condition: "above" })).toEqual({
      filter: "achievementPercentRange",
      options: { min: 50, max: 100 },
    });
  });

  it("maps the game lists, the block list negated", () => {
    expect(one("whitelist", { games: [10, "20"] })).toEqual({ filter: "appIdList", options: { appIds: [10, 20] } });
    expect(one("blacklist", { games: [10] })).toEqual({
      filter: "appIdList",
      options: { appIds: [10] },
      negate: true,
    });
  });

  it("maps a collection by its id, else by its exact name, and the earlier key", () => {
    expect(one("collection", { id: "uc-1", name: "Other" })).toEqual({
      filter: "collection",
      options: { collectionId: "uc-1" },
    });
    expect(one("collection", { id: "gone", name: "Couch" })).toEqual({
      filter: "collection",
      options: { collectionId: "uc-1" },
    });
    expect(one("collection", { id: "gone", name: "Nothing like it" })).toEqual({
      filter: "collection",
      options: { collectionId: "gone" },
    });
    expect(one("collection", { collection: "favorite" })).toEqual({
      filter: "collection",
      options: { collectionId: "favorite" },
    });
  });

  it("negates the flags that say the opposite", () => {
    expect(one("coming soon", { isComingSoon: false })).toEqual({ filter: "comingSoon", negate: true });
    expect(one("coming soon", { isComingSoon: true })).toEqual({ filter: "comingSoon" });
    expect(one("demo", { isDemo: false })).toEqual({
      filter: "shortcutType",
      options: { kinds: ["demo"] },
      negate: true,
    });
    expect(one("family sharing", { isFamilyShared: false })).toEqual({ filter: "familySharing", negate: true });
    expect(one("installed", { installed: false })).toEqual({ filter: "installed", negate: true });
    expect(one("installed", { installed: true })).toEqual({ filter: "installed" });
    expect(one("streamable", { isStreamable: false })).toEqual({
      filter: "remotePlayLocation",
      options: { mode: "remote" },
      negate: true,
    });
    expect(one("platform", { platform: "steam" })).toEqual({ filter: "nonSteam", negate: true });
    expect(one("platform", { platform: "nonSteam" })).toEqual({ filter: "nonSteam" });
  });

  it("maps the compatibility ratings by their level", () => {
    expect(one("deck compatibility", { category: 3 })).toEqual({
      filter: "deckCompatibility",
      options: { levels: ["verified"] },
    });
    expect(one("steamos compatibility", { category: 2 })).toEqual({
      filter: "steamosCompatibility",
      options: { levels: ["playable"] },
    });
    expect(one("machine compatibility", { category: 3 })).toEqual({
      filter: "machineCompatibility",
      options: { levels: ["verified"] },
    });
    expect(one("frame compatibility", { category: 0 })).toEqual({
      filter: "frameCompatibility",
      options: { levels: ["unknown"] },
    });
  });

  it("maps friends, at least one, or all of them for and", () => {
    const friends = [{ name: "a", steamid: 11 }, 22];
    expect(one("friends", { friends, mode: "or" })).toEqual({
      filter: "friends",
      options: { friends: [11, 22], min: 1 },
    });
    expect(one("friends", { friends, mode: "and" })).toEqual({
      filter: "friends",
      options: { friends: [11, 22], min: 2 },
    });
  });

  it("maps the folders and the card to their kind of storage", () => {
    expect(one("install folder", { driveName: "/run/media/deck/card" })).toEqual({
      filter: "libraryLocation",
      options: { category: "external" },
    });
    expect(one("install folder", { driveName: "/home/deck" })).toEqual({
      filter: "libraryLocation",
      options: { category: "internal" },
    });
    expect(one("sd card", { card: 0 })).toEqual({ filter: "libraryLocation", options: { category: "external" } });
  });

  it("maps the scores, the size, the time played, the features and the tags", () => {
    expect(one("review score", { scoreThreshold: 80, condition: "below", type: "steampercent" })).toEqual({
      filter: "reviewScore",
      options: { value: 80, op: "<=", source: "steam" },
    });
    expect(one("review score", { scoreThreshold: 70, condition: "above", type: "metacritic" })).toEqual({
      filter: "reviewScore",
      options: { value: 70, op: ">=", source: "metacritic" },
    });
    expect(one("size on disk", { gbThreshold: 10, condition: "above" })).toEqual({
      filter: "installedSizeRange",
      options: { minMB: 10240 },
    });
    expect(one("time played", { timeThreshold: 90, units: "minutes", condition: "above" })).toEqual({
      filter: "playtimeRange",
      options: { minHours: 1.5 },
    });
    expect(one("time played", { timeThreshold: 3, units: "hours", condition: "below" })).toEqual({
      filter: "playtimeRange",
      options: { maxHours: 3 },
    });
    expect(one("time played", { timeThreshold: 2, units: "days", condition: "above" })).toEqual({
      filter: "playtimeRange",
      options: { minHours: 48 },
    });
    expect(one("steam features", { features: [28, 23], mode: "and" })).toEqual({
      filter: "storeCategory",
      options: { ids: [28, 23], mode: "all" },
    });
    expect(one("tags", { tags: [3964, 19], mode: "or" })).toEqual({
      filter: "storeTag",
      options: { tags: ["3964", "19"], mode: "any" },
    });
  });

  it("maps a name pattern", () => {
    expect(one("regex", { regex: "^Half" })).toEqual({ filter: "nameRegex", options: { pattern: "^Half" } });
  });
});

describe("the plugin's own collections", () => {
  const local: World = {
    ...WORLD,
    localCollections: [
      { id: "c-1", name: "Couch", apps: [620, 730] },
      { id: "c-2", name: "Empty", apps: [] },
    ],
    otherAccounts: [{ account: "7", collections: [{ id: "c-9", name: "Theirs", apps: [10] }] }],
  };

  function copied(params: Record<string, unknown>, inverted = false) {
    const notes: Note[] = [];
    const copies = new Set<string>();
    const filters = [{ type: "local collection", inverted, params }];
    const piece = groupOf("and", filters, 0, { world: local, notes, copied: copies });
    return { piece, notes, copies: [...copies] };
  }

  it("become the list of their apps today, by id and else by exact name", () => {
    const byId = copied({ id: "c-1", name: "Old name" });
    const list = { filter: "appIdList", options: { appIds: [620, 730] } };
    expect(byId.piece).toEqual({ tree: { match: "all", conditions: [list] } });
    expect(byId.notes).toEqual([{ key: "tab_import_local_copy", values: { name: "Couch" } }]);
    expect(byId.copies).toEqual(["c-1"]);
    expect(copied({ id: "gone", name: "Couch" }).copies).toEqual(["c-1"]);
  });

  it("match nothing when empty or missing, and everything inverted", () => {
    expect(copied({ id: "c-2" }).piece).toEqual(NOTHING_PIECE);
    expect(copied({ id: "gone", name: "Nowhere" })).toMatchObject({
      piece: NOTHING_PIECE,
      notes: [{ key: "tab_import_local_missing", values: { name: "Nowhere" } }],
      copies: [],
    });
    expect(copied({ id: "gone", name: "Nowhere" }, true).piece).toEqual({ constant: "everything" });
  });

  it("say which account a collection of another account belongs to", () => {
    expect(copied({ id: "c-9", name: "Theirs" }).notes).toEqual([
      { key: "tab_import_local_other", values: { name: "Theirs", account: "7" } },
    ]);
  });
});

describe("the date filters", () => {
  it("read a year, a month or a day from its start for above and to its end for below", () => {
    expect(one("release date", { date: { year: 2020 }, condition: "above" })).toEqual({
      filter: "releaseDate",
      options: { op: "after", ts: seconds(new Date(2020, 0, 1)) },
    });
    expect(one("purchase date", { date: { year: 2020, month: 6 }, condition: "below" })).toEqual({
      filter: "purchaseDate",
      options: { op: "before", ts: seconds(new Date(2020, 6, 1)) - 1 },
    });
    expect(one("release date", { date: { year: 2024, month: 3, day: 15 }, condition: "below" })).toEqual({
      filter: "releaseDate",
      options: { op: "before", ts: seconds(new Date(2024, 2, 16)) - 1 },
    });
    expect(one("release date", { date: 1_600_000_000, condition: "above" })).toEqual({
      filter: "releaseDate",
      options: { op: "after", ts: 1_600_000_000 },
    });
  });

  it("read days ago as that day, whole, and the date before them", () => {
    expect(one("purchase date", { daysAgo: 30, condition: "above" })).toEqual({
      filter: "purchaseDate",
      options: { op: "after", ts: seconds(new Date(2026, 10, 2)) },
    });
    expect(one("purchase date", { daysAgo: 30, date: { year: 2021 }, condition: "above" })).toEqual({
      filter: "purchaseDate",
      options: { op: "after", ts: seconds(new Date(2021, 0, 1)) },
    });
  });

  it("let unknown speak only for the apps without the date", () => {
    expect(one("release date", { isUnknown: true, condition: "above" })).toEqual({
      filter: "releaseDate",
      options: { op: "unknown" },
    });
    expect(one("purchase date", { date: { year: 2021 }, daysAgo: 5, isUnknown: true, condition: "above" })).toEqual({
      match: "any",
      conditions: [
        { filter: "purchaseDate", options: { op: "after", ts: seconds(new Date(2021, 0, 1)) } },
        { filter: "purchaseDate", options: { op: "unknown" } },
      ],
    });
  });

  it("turn last played into played within the days or not played for them, counted at the import", () => {
    expect(one("last played", { daysAgo: 30, condition: "above" })).toEqual({
      filter: "playedWithinDays",
      options: { days: 30 },
    });
    expect(one("last played", { daysAgo: 60, condition: "below" })).toEqual({
      filter: "neglected",
      options: { days: 60 },
    });
    const since = one("last played", { date: { year: 2026, month: 11, day: 1 }, condition: "above" });
    expect(since).toEqual({ filter: "playedWithinDays", options: { days: 32 } });
  });
});

describe("negations and groups", () => {
  it("negates an inverted filter of any type", () => {
    expect(one("installed", { installed: true }, true)).toEqual({ filter: "installed", negate: true });
    expect(one("installed", { installed: false }, true)).toEqual({ filter: "installed" });
    expect(one("blacklist", { games: [1] }, true)).toEqual({ filter: "appIdList", options: { appIds: [1] } });
  });

  it("keeps groups at every depth, joined as their mode says", () => {
    const deep = {
      type: "merge",
      params: {
        mode: "or",
        filters: [
          { type: "installed", params: { installed: true } },
          {
            type: "merge",
            inverted: true,
            params: {
              mode: "and",
              includesHidden: true,
              filters: [
                { type: "merge", params: { mode: "or", filters: [{ type: "demo", params: { isDemo: true } }] } },
              ],
            },
          },
        ],
      },
    };
    expect(one("merge", deep.params)).toEqual({
      match: "any",
      conditions: [
        { filter: "installed" },
        {
          match: "all",
          negate: true,
          conditions: [{ match: "any", conditions: [{ filter: "shortcutType", options: { kinds: ["demo"] } }] }],
        },
      ],
    });
  });

  it("joins a tab's filters by any for or", () => {
    const { piece } = mapped([{ type: "installed", params: {} }], "or");
    expect(piece).toEqual({ tree: { match: "any", conditions: [{ filter: "installed" }] } });
  });
});

describe("the constants", () => {
  const constant = (type: string, params: Record<string, unknown>, inverted = false) =>
    mapped([{ type, inverted, params }]).piece;

  it("keep nothing for an empty allow list and a pattern that is not there", () => {
    expect(constant("whitelist", { games: [] })).toEqual({ constant: "nothing" });
    expect(constant("regex", {})).toEqual({ constant: "nothing" });
  });

  it("keep everything for an empty block list, an empty pattern and empty lists", () => {
    for (const [type, params] of [
      ["blacklist", { games: [] }],
      ["regex", { regex: "" }],
      ["friends", { friends: [] }],
      ["tags", { tags: [] }],
      ["steam features", { features: [] }],
    ] as const)
      expect(constant(type, params), type).toEqual({ constant: "everything" });
  });

  it("flip under negation", () => {
    expect(constant("whitelist", { games: [] }, true)).toEqual({ constant: "everything" });
    expect(constant("blacklist", { games: [] }, true)).toEqual({ constant: "nothing" });
  });

  it("fold in each kind of group", () => {
    const everything: Piece = { constant: "everything" };
    const nothing: Piece = { constant: "nothing" };
    const kept: Piece = { tree: { filter: "installed" } };
    expect(folded("all", [everything, kept])).toEqual({ tree: { match: "all", conditions: [{ filter: "installed" }] } });
    expect(folded("all", [nothing, kept])).toEqual(nothing);
    expect(folded("any", [nothing, kept])).toEqual({ tree: { match: "any", conditions: [{ filter: "installed" }] } });
    expect(folded("any", [everything, kept])).toEqual(everything);
    expect(folded("all", [])).toEqual(everything);
    expect(folded("any", [])).toEqual(nothing);
  });
});

describe("what does not come over as it was", () => {
  it("drops filters without a type in silence, and reports the unknown ones", () => {
    const { piece, notes } = mapped([
      { params: {} },
      { type: "hltb", params: {} },
      { type: "installed", params: {} },
    ]);
    expect(piece).toEqual({ tree: { match: "all", conditions: [{ filter: "installed" }] } });
    expect(notes).toEqual([{ key: "tab_import_unknown", values: { type: "hltb" } }]);
  });

  it("carries a time played in days with no line in the report", () => {
    const days = { type: "time played", params: { timeThreshold: 1, units: "days", condition: "below" } };
    expect(mapped([days]).notes).toEqual([]);
  });

  it("says a mode left out of an all group shows more games, and out of an any group fewer", () => {
    const odd = { type: "time played", params: { timeThreshold: 3, condition: "sideways" } };
    expect(mapped([odd]).notes).toEqual([{ key: "tab_import_left_more", values: { type: "time played" } }]);
    expect(mapped([odd, { type: "installed", params: {} }], "or").notes).toEqual([
      { key: "tab_import_left_fewer", values: { type: "time played" } },
    ]);
  });

  it("says an inverted group without its unsupported filter shows fewer games", () => {
    const inverted = {
      type: "merge",
      inverted: true,
      params: { mode: "and", filters: [{ type: "regex", params: { regex: "(" } }, { type: "installed", params: {} }] },
    };
    const { piece, notes } = mapped([inverted]);
    expect(piece).toEqual({
      tree: { match: "all", conditions: [{ match: "all", negate: true, conditions: [{ filter: "installed" }] }] },
    });
    expect(notes).toEqual([{ key: "tab_import_left_fewer", values: { type: "regex" } }]);
  });

  it("reports the types that come over as a near condition", () => {
    const close = [
      { type: "install folder", params: { driveName: "/home" } },
      { type: "last played", params: { daysAgo: 3, condition: "above" } },
      { type: "platform", params: { platform: "steam" } },
      { type: "platform", params: { platform: "nonSteam" } },
      { type: "regex", params: { regex: "a" } },
      { type: "sd card", params: {} },
      { type: "streamable", params: { isStreamable: true } },
    ];
    const types = mapped(close).notes.map((n) => [n.key, n.values?.type]);
    expect(types).toEqual(
      ["install folder", "last played", "platform", "regex", "sd card", "streamable"].map((t) => [
        "tab_import_approximate",
        t,
      ]),
    );
  });

  it("leaves out last played that only asks for the unknown", () => {
    const { piece, notes } = mapped([{ type: "last played", params: { isUnknown: true, condition: "above" } }]);
    expect(piece).toEqual({ constant: "everything" });
    expect(notes).toEqual([{ key: "tab_import_left_more", values: { type: "last played" } }]);
  });
});
