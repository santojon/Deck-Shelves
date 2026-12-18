import { describe, expect, it } from "vitest";
import { accountNumber, entryFor, type ReadFile, readTabFile } from "../../tab-import/file";

// An account whose SteamID64's low 32 bits are 42.
const STEAM_ID = "76561197960265770";

const read = (doc: unknown): ReadFile => {
  const file = readTabFile(JSON.stringify(doc));
  if (file.kind !== "read") throw new Error(`refused: ${file.reason}`);
  return file;
};

describe("reading the tab plugin's settings file", () => {
  it("refuses a text that is not JSON, and JSON with neither accounts nor tabs", () => {
    expect(readTabFile("{ not json")).toEqual({ kind: "refused", reason: "not-json" });
    expect(readTabFile('{"tags": {}}')).toEqual({ kind: "refused", reason: "no-tabs" });
    expect(readTabFile("[1, 2]")).toEqual({ kind: "refused", reason: "no-tabs" });
    expect(readTabFile("7")).toEqual({ kind: "refused", reason: "no-tabs" });
  });

  it("reads each account entry's tabs, kept by id", () => {
    const file = read({
      usersDict: {
        "42": { tabs: { a: { title: "Couch", position: 0, filters: [], filtersMode: "or" } } },
        "7": { tabs: {} },
      },
    });
    expect(file.entries).toEqual([
      { account: "7", tabs: [], localCollections: [] },
      {
        account: "42",
        tabs: [
          expect.objectContaining({ id: "a", title: "Couch", position: 0, filters: [], filtersMode: "or" }),
        ],
        localCollections: [],
      },
    ]);
  });

  it("reads a file with tabs at the top as one entry without an account", () => {
    const file = read({ tabs: { a: { title: "A", position: 1 } } });
    expect(file.entries).toEqual([
      { tabs: [expect.objectContaining({ id: "a", title: "A" })], localCollections: [] },
    ]);
  });

  it("reads each account's own collections by id, with their names and apps", () => {
    const file = read({
      usersDict: {
        "42": {
          tabs: {},
          local_collections: {
            "c-1": { name: "Couch", apps: [620, "x", 440.5, 730] },
            "c-2": { apps: [] },
            "c-3": "not one",
          },
        },
      },
    });
    expect(file.entries[0]?.localCollections).toEqual([
      { id: "c-1", name: "Couch", apps: [620, 730] },
      { id: "c-2", name: "", apps: [] },
    ]);
  });

  it("reads whether hidden games were in, as the app types the earlier releases meant", () => {
    const file = read({
      tabs: {
        all: { includesHidden: true, filters: [] },
        games: { includesHidden: false, filters: [] },
        none: { filters: [] },
        given: { categoriesToInclude: 8211, includesHidden: false, filters: [] },
      },
    });
    expect(file.entries[0]?.tabs.map((t) => t.categories)).toEqual([17, 1, undefined, 8211]);
  });

  it("reads the Deck tab's earlier id as the one it has now", () => {
    const file = read({ tabs: { DeckGames: { title: "Great on Deck", position: 0 } } });
    expect(file.entries[0]?.tabs[0]?.id).toBe("GreatOnDeck");
  });

  it("takes the title from the id, and a tab without a position as hidden", () => {
    const file = read({ tabs: { Installed: {} } });
    expect(file.entries[0]?.tabs[0]).toMatchObject({ id: "Installed", title: "Installed", position: -1 });
  });

  it("names each option that does not come over once per file", () => {
    const file = read({
      tag_overrides: { "620": [1] },
      usersDict: {
        "42": {
          tabProfiles: { work: {} },
          tabs: { a: { flattenGroups: true, filters: [] }, b: { flattenGroups: true, filters: [] } },
        },
      },
    });
    expect(file.uncarried).toEqual(["profiles", "flattened", "tagAdjustments"]);
    expect(read({ usersDict: { "42": { tabProfiles: {}, tabs: {} } } }).uncarried).toEqual([]);
  });
});

describe("choosing the account's entry", () => {
  const file = read({ usersDict: { "42": { tabs: { a: {} } }, "7": { tabs: { a: {}, b: {} } } } });

  it("is the low 32 bits of the SteamID64, in decimal", () => {
    expect(accountNumber(STEAM_ID)).toBe("42");
    expect(accountNumber("not an id")).toBeUndefined();
  });

  it("takes the signed-in account's entry", () => {
    expect(entryFor(file, STEAM_ID)).toEqual({ entry: file.entries.find((e) => e.account === "42") });
  });

  it("offers the other entries with their tab counts, and picks none, without the account's", () => {
    expect(entryFor(file, "76561197960265729")).toEqual({
      choices: [
        { account: "7", tabs: 2 },
        { account: "42", tabs: 1 },
      ],
    });
    expect(entryFor(file, undefined)).toHaveProperty("choices");
  });

  it("takes a file's only entry when its tabs are at the top", () => {
    const top = read({ tabs: { a: {} } });
    expect(entryFor(top, STEAM_ID)).toEqual({ entry: top.entries[0] });
  });
});
