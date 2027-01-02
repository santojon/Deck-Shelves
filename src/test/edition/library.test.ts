import type { LibraryApp } from "@deck-shelves/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { libraryPort } from "../../ports/library";
import { game, library, sources } from "./bound-library";
import { type FakeClientOptions, type FakeOverview, fakeClient } from "./fake-client";
import { quietLog } from "./fake-loader";

const SHORTCUT = 1073741824;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** The only app, once what the client says of it counts. */
const only = (overview: FakeOverview, options: FakeClientOptions = {}, desktop = false) => {
  const { port } = library({ ...options, apps: [overview] }, { desktop });
  vi.advanceTimersByTime(4000);
  return port.apps()[0] as LibraryApp;
};

describe("the library", () => {
  it("reads an app's overview field by field", () => {
    const { fake, port } = library({
      favorites: [10],
      apps: [
        game({
          sort_as: "aurora drift",
          per_client_data: [{ clientid: "0", installed: true, display_status: 11 }],
          cloud_available: true,
          BIsBorrowed: () => false,
          steam_deck_compat_category: 3,
          steam_os_compat_category: 2,
          // Machine in bits 6 and 7, frame in bits 8 and 9.
          steam_hw_compat_category_packed: (2 << 6) | (1 << 8),
          xbox_controller_support: 2,
          minutes_playtime_forever: 1260,
          minutes_playtime_last_two_weeks: 300,
          rt_last_time_played: 1_760_000_000,
          rt_purchased_time: 1_740_000_000,
          rt_recent_activity_time: 1_750_000_000,
          rt_original_release_date: 0,
          rt_steam_release_date: 1_730_000_000,
          size_on_disk: "12000000000",
          metacritic_score: 86,
          review_percentage: 92,
        }),
      ],
    });
    fake.details.set(10, {
      details: { strDeveloperName: "Northwind Forge", strPublisherName: "Lumen House" },
    });
    expect(port.apps()).toEqual([
      {
        appId: 10,
        name: "Aurora Drift",
        sortAs: "aurora drift",
        kind: "game",
        installed: true,
        installedElsewhere: false,
        updatePending: false,
        displayStatus: 11,
        favorite: true,
        hidden: false,
        cloudSaves: true,
        familyShared: false,
        owned: true,
        sizeOnDiskBytes: 12_000_000_000,
        metacritic: 86,
        reviewPercent: 92,
        developers: ["Northwind Forge"],
        publishers: ["Lumen House"],
        deckCompatibility: "verified",
        steamosCompatibility: "playable",
        machineCompatibility: "playable",
        frameCompatibility: "unsupported",
        controllerSupport: "full",
        playtimeMinutes: 1260,
        playtimeTwoWeeksMinutes: 300,
        lastPlayed: 1_760_000_000_000,
        purchased: 1_740_000_000_000,
        recentActivity: 1_750_000_000_000,
        released: 1_730_000_000_000,
      },
    ]);
  });

  it("keeps an app whose loan and hidden checks throw, without those answers", () => {
    const failing = () => {
      throw new Error("not yet");
    };
    const { fake, port } = library({ apps: [game({ BIsBorrowed: failing })] });
    fake.scope.collectionStore.BIsHidden = failing;
    expect(port.apps()).toEqual([
      {
        appId: 10,
        name: "Aurora Drift",
        kind: "game",
        installedElsewhere: false,
        favorite: false,
        hidden: false,
        owned: true,
      },
    ]);
  });

  it("leaves out what the overview does not hold", () => {
    expect(only({ appid: 7, display_name: "Bare" })).toEqual({
      appId: 7,
      name: "Bare",
      installedElsewhere: false,
      favorite: false,
      hidden: false,
      owned: true,
    });
  });

  it("skips an entry without an id or a name", () => {
    const { port } = library({ apps: [{ appid: 1 }, { appid: 0, display_name: "No id" }, game()] });
    expect(port.apps().map((app) => app.appId)).toEqual([10]);
  });

  it("keeps an app whose overview throws on one field, without that field", () => {
    const broken = {
      appid: 3,
      display_name: "Broken",
      get app_type(): number {
        throw new Error("moved");
      },
    };
    const { port } = library({ apps: [broken, game()] });
    expect(port.apps().map((app) => [app.appId, app.kind])).toEqual([
      [3, undefined],
      [10, "game"],
    ]);
  });

  it.each([
    [1, "game"],
    [2, "software"],
    [4, "tool"],
    [8, "demo"],
    [32, "dlc"],
    [64, "other"],
    [256, "config"],
    [2048, "video"],
    [8192, "soundtrack"],
    [65536, "beta"],
    [SHORTCUT, "shortcut"],
    [16, "tool"],
  ])("names the client's app type %i as %s", (type, kind) => {
    expect(only(game({ app_type: type })).kind).toBe(kind);
  });

  it("counts only this device's copy as installed, and another device's as installed elsewhere", () => {
    const here = { clientid: "0", installed: true, display_status: 11 };
    const there = { clientid: "42", display_status: 11 };
    const state = (copies: unknown[], remote?: unknown[]) => {
      const app = only(game({ per_client_data: copies, remote_per_client_data: remote }));
      return [app.installed, app.installedElsewhere];
    };
    expect(state([here])).toEqual([true, false]);
    expect(state([here, there])).toEqual([true, true]);
    expect(state([there])).toEqual([false, true]);
    expect(state([{ clientid: "0", display_status: 9 }], [there])).toEqual([false, true]);
    expect(state([{ clientid: "0", display_status: 11 }])).toEqual([true, false]);
  });

  it("never takes the account's mark for this device's: without a copy listed, only a size on the disk does", () => {
    const state = (more: Record<string, unknown>) => {
      const app = only(game(more));
      return [app.installed, app.installedElsewhere];
    };
    expect(state({ installed: true })).toEqual([false, true]);
    expect(state({ installed: true, size_on_disk: "9" })).toEqual([true, false]);
    expect(state({ installed: false, size_on_disk: "9" })).toEqual([false, false]);
    expect(state({ size_on_disk: "9" })).toEqual([true, false]);
    expect(state({})).toEqual([undefined, false]);
  });

  it("takes another device's copy as installed there by its mark, while it updates too", () => {
    const there = { clientid: "42", installed: true, display_status: 6 };
    expect(only(game({ installed: true, per_client_data: [there] }))).toMatchObject({
      installed: false,
      installedElsewhere: true,
    });
  });

  it("takes the account's mark as another device's where its copies do not say it", () => {
    const copies = { per_client_data: [{ clientid: "0" }], remote_per_client_data: [{ clientid: "42" }] };
    expect(only(game({ installed: true, ...copies }))).toMatchObject({
      installed: false,
      installedElsewhere: true,
    });
  });

  it("tells a shortcut of another device from one added here", () => {
    const shortcut = (more: Record<string, unknown>) => {
      const app = only(game({ app_type: SHORTCUT, installed: true, ...more }));
      return [app.installed, app.installedElsewhere];
    };
    const there = [{ clientid: "42" }];
    expect(shortcut({ per_client_data: there })).toEqual([false, true]);
    expect(shortcut({ per_client_data: [], remote_per_client_data: there })).toEqual([false, true]);
    // Added here and never played, with no state written by a tool.
    expect(shortcut({ per_client_data: [{ clientid: "0" }] })).toEqual([true, false]);
    // A tool says it is not installed here, though the client marks every shortcut.
    const gone = [{ clientid: "0", installed: false }];
    expect(shortcut({ per_client_data: gone })).toEqual([false, false]);
  });

  it("takes a shortcut as installed by its own copy, else by its size or a play on this device", () => {
    const shortcut = (more: Record<string, unknown>) =>
      only(game({ app_type: SHORTCUT, ...more })).installed;
    expect(shortcut({ per_client_data: [{ clientid: "0", installed: false }], size_on_disk: "5" })).toBe(false);
    expect(shortcut({ size_on_disk: "5" })).toBe(true);
    expect(shortcut({ size_on_disk: "0", rt_last_time_locally_played: 1_700_000_000 })).toBe(true);
    expect(shortcut({ size_on_disk: "0", installed: true })).toBe(false);
    expect(shortcut({})).toBe(false);
  });

  describe("a shortcut with no copy listed yet", () => {
    const early = (more: Record<string, unknown> = {}) =>
      game({ app_type: SHORTCUT, installed: true, ...more });

    it.each([{}, { per_client_data: [], remote_per_client_data: [] }])(
      "is not said to be installed, nor rated by a zero: %j",
      (copies) => {
        const ratings = { steam_deck_compat_category: 0, steam_hw_compat_category_packed: 0 };
        const app = only(early({ ...ratings, ...copies }));
        expect([app.installed, app.deckCompatibility, app.machineCompatibility]).toEqual(
          Array(3).fill(undefined),
        );
      },
    );

    it("keeps the rating the client gives it", () => {
      expect(only(early({ steam_deck_compat_category: 3 })).deckCompatibility).toBe("verified");
    });

    it("does not hold the library, and is told once its copies are listed", () => {
      const ids = [11, 12, 13];
      const { port, fake } = library({ apps: [game(), ...ids.map((appid) => early({ appid }))] });
      const told = vi.fn();
      port.subscribe(told);
      expect(port.loaded).toBe(true);
      const installed = () => port.apps().map((app) => app.installed);
      expect(installed()).toEqual(Array(4).fill(undefined));

      const copies = [{ clientid: "0" }, { clientid: "42" }, { clientid: "0", installed: false }];
      copies.forEach((copy, i) => {
        fake.apps.set(ids[i] ?? 0, early({ appid: ids[i], per_client_data: [copy] }));
      });
      fake.send("overviews");
      vi.advanceTimersByTime(5000);
      expect(told).toHaveBeenCalledWith({});
      expect(installed()).toEqual([undefined, true, false, false]);
    });
  });

  it("says an app does not run here only when the client says so, or on a desktop client that says nothing", () => {
    const local = (flag?: boolean) => [{ clientid: "0", is_available_on_current_platform: flag }];
    expect(only(game({ per_client_data: local(false) })).availableHere).toBe(false);
    expect(only(game({ per_client_data: local(true) }), {}, true).availableHere).toBe(true);
    expect(only(game({ per_client_data: local() })).availableHere).toBeUndefined();
    expect(only(game({ per_client_data: local() }), {}, true).availableHere).toBe(false);
  });

  it("takes a game as hidden from the overview or, at once, from the collections", () => {
    expect(only(game({ visible_in_game_list: false })).hidden).toBe(true);
    expect(only(game({ visible_in_game_list: true }), { hidden: [10] }).hidden).toBe(true);
    expect(only(game({ visible_in_game_list: true })).hidden).toBe(false);
  });

  it("says an update waits by the copy's status, its bytes left or this device's queue", () => {
    const copy = (more: Record<string, unknown>) =>
      game({ per_client_data: [{ clientid: "0", installed: true, ...more }] });
    expect(only(copy({ display_status: 19 })).updatePending).toBe(true);
    expect(only(copy({ display_status: 11, bytes_to_download: 4096 })).updatePending).toBe(true);
    expect(only(copy({ display_status: 11 })).updatePending).toBe(false);

    const queued = library({ apps: [copy({ display_status: 14 })] });
    queued.fake.downloads.push({ appid: 10, completed: false }, { appid: 11, completed: true });
    expect(queued.port.apps()[0]?.updatePending).toBe(true);
  });

  it("lists the stored collections and the one of the installed games, each with its apps", () => {
    const { port } = library({
      apps: [game({ installed: true }), { appid: 11, display_name: "Brass Harbor" }],
      collections: [
        { id: "uc-couch", displayName: "Couch Co-op", apps: [11, 10, 99] },
        { id: "uc-smart", displayName: "Smart", bIsDynamic: true, apps: [] },
        { id: "local-install", displayName: "Stored twice", apps: [11] },
      ],
    });
    expect(port.collections()).toEqual([
      { id: "uc-couch", name: "Couch Co-op", dynamic: false, appIds: [11, 10] },
      { id: "uc-smart", name: "Smart", dynamic: true, appIds: [] },
      { id: "local-install", name: "Stored twice", dynamic: false, appIds: [11] },
    ]);
    expect(port.tabs()).toEqual([]);
  });

  it("waits for the client to build its collections, then says it is loaded", () => {
    const { port, fake } = library({ ready: false, apps: [game()] });
    const told = vi.fn();
    port.subscribe(told);
    expect([port.loaded, port.apps(), port.collections()]).toEqual([false, [], []]);
    vi.advanceTimersByTime(500);
    expect(port.loaded).toBe(false);

    fake.state.ready = true;
    vi.advanceTimersByTime(1000);
    expect(port.loaded).toBe(true);
    expect(told).toHaveBeenCalledTimes(1);
    expect(told).toHaveBeenCalledWith({});
    expect(port.apps()).toHaveLength(1);
    vi.advanceTimersByTime(120_000);
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("reads the collections the client fills after the first listing, though it tells nothing", () => {
    const { port, fake } = library({ apps: [game()] });
    const told = vi.fn();
    port.subscribe(told);
    expect(port.collections().map((list) => list.id)).not.toContain("uc-couch");

    fake.collections.set("uc-couch", { id: "uc-couch", displayName: "Couch Co-op", apps: [10] });
    vi.advanceTimersByTime(5000);
    expect(told).toHaveBeenCalledWith({});
    expect(port.collections()).toContainEqual({
      id: "uc-couch",
      name: "Couch Co-op",
      dynamic: false,
      appIds: [10],
    });
  });

  it("tells nothing while the collections stay as listed, and lets go after some minutes", () => {
    const { port } = library({ apps: [game()] });
    const told = vi.fn();
    port.subscribe(told);
    port.collections();
    vi.advanceTimersByTime(10 * 60_000);
    expect(told).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves the collections to the client's notice where its store gives one", () => {
    const fake = fakeClient({ apps: [game()] });
    const changed = new Set<() => void>();
    Object.assign(fake.scope.collectionStore, {
      on: (_: string, listener: () => void) => void changed.add(listener),
      off: (_: string, listener: () => void) => void changed.delete(listener),
    });
    const { port, stop } = libraryPort(sources(fake).from, quietLog);
    const told = vi.fn();
    port.subscribe(told);
    port.collections();
    vi.advanceTimersByTime(10_000);
    expect(vi.getTimerCount()).toBe(0);

    fake.collections.set("uc-couch", { id: "uc-couch", displayName: "Couch Co-op", apps: [10] });
    for (const listener of changed) listener();
    vi.advanceTimersByTime(5000);
    expect(port.collections().map((list) => list.id)).toContain("uc-couch");
    expect(told).toHaveBeenCalled();
    stop();
  });

  it("has the collections the plugin changed at the next read, amid a burst of notices", () => {
    const { port, fake, renewCollections } = library({ apps: [game()] });
    const told = vi.fn();
    port.subscribe(told);
    fake.send("overviews");
    const { length } = port.collections();
    fake.collections.set("uc-couch", { id: "uc-couch", displayName: "Couch Co-op", apps: [10] });
    expect(port.collections()).toHaveLength(length);
    renewCollections();
    const lists = port.collections();
    expect(lists.map((list) => list.name)).toContain("Couch Co-op");
    expect(port.collections()).toBe(lists);
    told.mockClear();
    vi.advanceTimersByTime(5000);
    expect(told).toHaveBeenCalledWith({});
  });

  it("reads no collection again before the library is listed or once stopped", () => {
    const early = library({ ready: false });
    early.renewCollections();
    expect(early.port.collections()).toEqual([]);

    const { port, fake, renewCollections, stop } = library({ apps: [game()] });
    const lists = port.collections();
    stop();
    fake.collections.set("uc-couch", { id: "uc-couch", apps: [10] });
    renewCollections();
    expect(port.collections()).toBe(lists);
  });

  it("stops asking a client that never lists its library", () => {
    library({ ready: false });
    vi.advanceTimersByTime(120_000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is loaded by the client's own notice before the next try", () => {
    const { port, fake } = library({ ready: false, apps: [game()] });
    fake.state.ready = true;
    fake.send("overviews");
    expect(port.loaded).toBe(true);
  });

  it("is not loaded while the client has its collections but has not listed its apps", () => {
    const { port, fake } = library();
    expect(port.loaded).toBe(false);
    fake.apps.set(10, game());
    fake.send("overviews");
    expect(port.loaded).toBe(true);
    expect(port.apps()).toHaveLength(1);
  });

  it("tells each read of the listing and each change at the debug level", () => {
    const fake = fakeClient({ apps: [game()] });
    const lines: string[] = [];
    const log = { ...quietLog, debug: (message: string) => void lines.push(message) };
    const { port, stop } = libraryPort(sources(fake).from, log);
    port.apps();
    fake.apps.set(11, game({ appid: 11 }));
    fake.send("overviews");
    vi.advanceTimersByTime(5000);
    port.apps();
    expect(lines.filter((line) => line === "the library was read")).toHaveLength(2);
    expect(lines).toContain("the library changed");
    stop();
  });

  it("takes a library still empty at the last try as it is", () => {
    const { port } = library();
    vi.advanceTimersByTime(30_000);
    expect(port.loaded).toBe(false);
    vi.advanceTimersByTime(2_000);
    expect(port.loaded).toBe(true);
    expect(port.apps()).toEqual([]);
  });

  it("reads the listing again only after a change, told at most once in five seconds", () => {
    const { port, fake } = library({ apps: [game()] });
    const told = vi.fn();
    port.subscribe(told);
    const first = port.apps();
    expect(port.apps()).toBe(first);

    fake.apps.set(11, { appid: 11, display_name: "Brass Harbor" });
    expect(port.apps()).toBe(first);
    vi.advanceTimersByTime(5000);
    for (let tick = 0; tick < 20; tick += 1) fake.send("overviews");
    expect(told).toHaveBeenCalledTimes(1);
    expect(port.apps().map((app) => app.appId)).toEqual([10, 11]);

    fake.apps.delete(10);
    fake.send("overviews");
    expect(port.apps()).toHaveLength(2);
    vi.advanceTimersByTime(5000);
    expect(told).toHaveBeenCalledTimes(2);
    expect(port.apps().map((app) => app.appId)).toEqual([11]);
  });

  it("tells nobody after the stop, and leaves no registration or timer", () => {
    const { port, fake, stop } = library({ ready: false });
    const told = vi.fn();
    const off = port.subscribe(told);
    expect(fake.listening("overviews")).toBe(1);
    stop();
    expect(fake.listening("overviews")).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    off();
    fake.state.ready = true;
    vi.advanceTimersByTime(60_000);
    expect(told).not.toHaveBeenCalled();
  });

  it("opens an app's page, a collection's page and the library for any other source", () => {
    const { port, navigation } = library();
    port.openApp?.(1001);
    port.openSource?.({ type: "collection", collectionId: "uc-couch" }, "Couch");
    port.openSource?.({ type: "tab", tab: "installed" }, "Installed");
    port.openSource?.({ type: "collection" }, "No id");
    expect(navigation).toEqual([
      "/library/app/1001",
      "/library/collection/uc-couch",
      "/library",
      "/library",
    ]);
  });

  it("keeps the core's call when opening a page throws", () => {
    const failing = {
      open() {
        throw new Error("no router");
      },
    };
    const { port } = libraryPort(sources(fakeClient(), failing).from, quietLog);
    expect(() => port.openApp?.(1001)).not.toThrow();
  });
});
