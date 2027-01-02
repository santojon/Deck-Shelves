import {
  BackendError,
  type BackendPort,
  type EnvironmentPort,
  type InputEvent,
  type LibraryPort,
  type RecentsPort,
  type RecentsStatus,
} from "@deck-shelves/core";
import { describe, expect, it } from "vitest";
import { qaFlags } from "../../../scripts/build/qa-flags.mjs";
import { forcedParty } from "../../qa/flags";
import { qaDocument } from "../../qa/document";
import { qaLog, qaPorts, qaRead, qaScreens, qaStart } from "../../qa";
import {
  failingRecents,
  movedClock,
  playlessLibrary,
  PRESSED_EVERY_MS,
  pressedUntilShown,
  qaBackend,
  quickShowcase,
} from "../../qa/ports";
import { quietLog } from "./fake-loader";

const USER = { schemaVersion: 3, enabled: true, shelves: [{ id: "mine", title: "Mine" }] };

const backendOf = (calls: string[]): BackendPort => ({
  call: async (method) => {
    calls.push(method);
    return method === "get_settings" ? { state: USER, rev: 4 } : { method };
  },
});

describe("the QA flags of a build", () => {
  it("are the DS_QA_ variables set, without the prefix, and none in production", () => {
    const env = {
      DS_QA_ALERTS_FIXTURE: "1",
      DS_QA_LEVEL: "light",
      DS_QA_LONG_ROW: "500",
      DS_QA_DEVELOPER: "",
      HOME: "/home",
    };
    expect(qaFlags(env, "development")).toEqual({ ALERTS_FIXTURE: "1", LEVEL: "light", LONG_ROW: "500" });
    expect(qaFlags(env, "production")).toEqual({});
  });

  it("stop the build on a name that is not one", () => {
    expect(() => qaFlags({ DS_QA_ALERT: "1" }, "development")).toThrow("DS_QA_ALERT is not a QA flag");
  });
});

describe("the settings a QA build shows", () => {
  it("start from the user's, and the flags combine", () => {
    const doc = qaDocument({ state: USER }, { SMART_SHELVES_FIXTURE: "1", LEVEL: "light" });
    expect(doc.shelves).toEqual(USER.shelves);
    expect(doc.lightModeEnabled).toBe(true);
    expect((doc.smartShelves as unknown[]).length).toBe(4);
  });

  it("are the defaults on a fresh install and empty on a first run", () => {
    expect(qaDocument(USER, { FRESH_INSTALL: "1" })).toEqual({});
    expect(qaDocument(USER, { FORCE_FIRST_RUN: "1" })).toMatchObject({ enabled: false, shelves: [] });
  });

  it("put the test shelves in place, with a hidden one when asked", () => {
    const doc = qaDocument(USER, { FORCE_ALL_SHELVES_HIDE_RECENTS: "1", FORCE_HIDDEN_SHELF: "1" });
    const shelves = doc.shelves as { id: string; hidden?: boolean }[];
    expect(doc.hideRecents).toBe(true);
    expect(shelves.map((shelf) => shelf.id).slice(0, 2)).toEqual(["mine", "qa-installed"]);
    expect(shelves).toHaveLength(8);
    expect(shelves.filter((shelf) => shelf.hidden).map((shelf) => shelf.id)).toEqual(["qa-hidden"]);
  });

  it("draw the test shelves at full page without the hero or the art behind them", () => {
    const doc = qaDocument({ ...USER, globalHeroEnabled: true, shelfHeroBackground: true }, { FULL_PAGE: "1" });
    expect(doc).toMatchObject({ globalFullPageShelf: true, globalHeroEnabled: false, shelfHeroBackground: false });
    expect((doc.shelves as { id: string }[]).map((shelf) => shelf.id)).toContain("qa-installed");
  });

  it("carry 30 shelves and 17 smart ones at 50 games on the stress fixture", () => {
    const doc = qaDocument(USER, { STRESS_FIXTURE: "1" });
    const stress = (doc.shelves as { id: string; limit: number; sort: string }[]).filter((shelf) => shelf.id !== "mine");
    expect(stress).toHaveLength(30);
    expect(doc.smartShelves).toHaveLength(17);
    expect(stress.every((shelf) => shelf.limit === 50)).toBe(true);
    expect(new Set(stress.map((shelf) => shelf.sort))).toEqual(new Set(["alphabetical", "recent"]));
  });

  it("follow the sample alerts on their own shelves, which the other fixtures add to", () => {
    const doc = qaDocument(USER, { ALERTS_FIXTURE: "1", FORCE_HIDDEN_SHELF: "1", SAVED_FILTERS_FIXTURE: "1" });
    const ids = (list: unknown) => (list as { id: string }[]).map((item) => item.id);
    expect(doc.alertsEnabled).toBe(true);
    expect((doc.alerts as unknown[]).length).toBeGreaterThan(5);
    expect(ids(doc.shelves)).toContain("sample-installed");
    expect(ids(doc.shelves)).toContain("qa-hidden");
    expect(ids(doc.savedFilters)).toEqual(expect.arrayContaining(["sample-wishlist", "qa-favorites"]));
  });

  it("turn the asked overlay on, with search and the side nav at their default combinations", () => {
    const user = {
      ...USER,
      buttonBindings: { navSearch: "X", cardQuickLaunch: "Y" },
      buttonBindingsDisabled: ["navSideNav"],
    };
    const search = qaDocument(user, { OVERLAY: "search" });
    expect(search).toMatchObject({ contextSearchEnabled: true, enabled: true, lightModeEnabled: false });
    expect(search.buttonBindings).toEqual({ cardQuickLaunch: "Y" });
    const nav = qaDocument(user, { OVERLAY: "nav" });
    expect(nav).toMatchObject({ sideNavEnabled: true, buttonBindingsDisabled: [] });
    expect(nav.shelves).toEqual(USER.shelves);
    expect(qaDocument(user, { OVERLAY: "screensaver" })).toMatchObject({
      screensaverShelvesEnabled: true,
      screensaverStartAfterSeconds: 1,
      buttonBindings: user.buttonBindings,
    });
    expect(qaDocument(user, { OVERLAY: "showcase" })).toMatchObject({
      showcaseModeEnabled: true,
      showcaseStartAfterSeconds: 599,
    });
    expect(qaDocument(user, { OVERLAY: "other" })).toEqual(user);
  });
});

describe("the backend of a QA build", () => {
  it("reads through the flags and refuses every write", async () => {
    const calls: string[] = [];
    const backend = qaBackend(backendOf(calls), { DEVELOPER: "1" });
    await expect(backend.call("get_settings")).resolves.toMatchObject({ devModeEnabled: true });
    await expect(backend.call("get_wishlist")).resolves.toEqual({ method: "get_wishlist" });
    await expect(backend.call("data_status")).resolves.toEqual({ on: false, reason: "fixture" });
    await expect(backend.call("save_picture", { name: "a.png", data: "AA==" })).resolves.toEqual({ ok: false });
    for (const write of ["set_settings", "data_call", "create_backup", "download_release", "erase_all_data"]) {
      await expect(backend.call(write)).rejects.toBeInstanceOf(BackendError);
    }
    expect(calls).toEqual(["get_settings", "get_wishlist"]);
  });
});

describe("the bindings of a QA build", () => {
  it("leave the play out of the library only for a Rewind with no game", () => {
    const app = { appId: 1, name: "One", playtimeMinutes: 90, lastPlayed: 1_700_000_000_000 };
    const shape = { loaded: true, apps: () => [app], collections: () => [] };
    const library = shape as unknown as LibraryPort;
    const empty = qaPorts({ library } as never, { REWIND_EMPTY: "1" }).library;
    const [played] = empty?.apps() ?? [];
    expect(played).toEqual({ appId: 1, name: "One", playtimeMinutes: undefined, lastPlayed: undefined });
    expect(empty?.loaded).toBe(true);
    expect(empty?.collections()).toEqual([]);
    expect(qaPorts({ library } as never, {}).library).toBe(library);
    expect(playlessLibrary(library).apps()[0]?.name).toBe("One");
  });

  it("give the same list without play until the library changes", () => {
    let listed = [{ appId: 1, name: "One", playtimeMinutes: 90 }];
    const library = { loaded: true, apps: () => listed } as unknown as LibraryPort;
    const playless = playlessLibrary(library);
    const first = playless.apps();
    expect(playless.apps()).toBe(first);
    listed = [...listed, { appId: 2, name: "Two", playtimeMinutes: 5 }];
    expect(playless.apps()).not.toBe(first);
    expect(playless.apps()).toHaveLength(2);
  });

  it("keep the cloud storage out and the client's idle times unwritten", async () => {
    let wrote = false;
    const ports = qaPorts(
      {
        roamingStorage: { read: async () => undefined, write: async () => {} },
        clientSettings: {
          readIdle: async () => ({}),
          writeIdle: async () => {
            wrote = true;
          },
        },
      } as never,
      {},
    );
    expect(ports.roamingStorage).toBeUndefined();
    await ports.clientSettings?.writeIdle({} as never);
    expect(wrote).toBe(false);
  });

  it("tell a recents row that failed, and never provide it", async () => {
    const heard: RecentsStatus[] = [];
    let provided = false;
    const provide = () => {
      provided = true;
    };
    const port = failingRecents({ provide } as unknown as RecentsPort);
    port.statuses((status) => heard.push(status));
    port.provide({} as never);
    await Promise.resolve();
    expect(provided).toBe(false);
    expect(heard.map((status) => status.kind)).toEqual(["failed"]);
  });

  it("move the clock to the Rewind's release day, or to the day named", () => {
    const at = Date.UTC(2026, 11, 12, 9);
    const environment = { clock: { now: () => at } } as unknown as EnvironmentPort;
    const day = (value: string) => new Date(movedClock(environment, value).clock.now()).toISOString().slice(0, 10);
    expect(day("1")).toBe("2026-12-18");
    expect(day("2027-01-10")).toBe("2027-01-10");
  });

  it("hold the plugin's language at the one named, and keep the rest of the environment", () => {
    const changed: string[] = [];
    const environment = {
      label: "Decky Loader",
      locale: {
        current: () => "pt-BR",
        subscribe: () => {
          changed.push("followed");
          return () => {};
        },
      },
    } as unknown as EnvironmentPort;
    const held = qaPorts({ environment } as never, { LOCALE: "en-US" }).environment;
    expect(held?.locale?.current()).toBe("en-US");
    held?.locale?.subscribe(() => {})();
    expect(changed).toEqual([]);
    expect(held?.label).toBe("Decky Loader");
    expect(qaPorts({ environment } as never, {}).environment?.locale?.current()).toBe("pt-BR");
  });

  it("start the showcase a second into its idle, and leave every other timer as it is", () => {
    const asked: number[] = [];
    const set = (ms: number) => {
      asked.push(ms);
      return () => {};
    };
    const environment = { timers: { set } } as unknown as EnvironmentPort;
    const quick = quickShowcase(environment);
    quick.timers.set(599_000, () => {});
    quick.timers.set(15_000, () => {});
    expect(asked).toEqual([1_000, 15_000]);
    const ports = qaPorts({ environment } as never, { OVERLAY: "showcase" });
    ports.environment?.timers.set(599_000, () => {});
    expect(asked).toEqual([1_000, 15_000, 1_000]);
  });

  it("press the overlay's combination as soon as the Home listens, until the Home shows it", () => {
    const later: [number, () => void][] = [];
    const timers = {
      set: (ms: number, run: () => void) => {
        later.push([ms, run]);
        return () => {};
      },
    };
    let made = 0;
    const home = { overlay: () => (made++ > 0 ? ({ close() {} } as never) : undefined) } as never;
    const opening = pressedUntilShown({ input: { subscribe: () => () => {} }, home }, "search", timers);
    const heard: InputEvent[] = [];
    opening.input.subscribe((event) => heard.push(event));
    opening.input.subscribe(() => {});
    expect(later.map(([ms]) => ms)).toEqual([0]);
    later.shift()?.[1]();
    const names = heard.filter((event) => event.pressed).map((event) => (event.device === "controller" ? event.name : ""));
    expect(names).toEqual(["L1", "R1"]);
    expect(later.map(([ms]) => ms)).toEqual([PRESSED_EVERY_MS]);
    opening.home.overlay?.({} as never);
    opening.home.overlay?.({} as never);
    later.shift()?.[1]();
    expect(later).toEqual([]);
    const none = pressedUntilShown({ input: { subscribe: () => () => {} }, home }, "screensaver", timers);
    none.input.subscribe(() => {});
    expect(later).toEqual([]);
  });

  it("presses until the Home shows it, and again once it closes by itself", () => {
    const later: (() => void)[] = [];
    const timers = {
      set: (_ms: number, then: () => void) => {
        later.push(then);
        return () => {};
      },
    };
    const told: string[] = [];
    let options: { closed?: (reason: "left") => void } = {};
    let ready = false;
    const home = {
      overlay: (given: typeof options) => {
        options = given;
        return ready ? { close() {} } : undefined;
      },
    } as never;
    const input = { subscribe: () => () => {} };
    const opening = pressedUntilShown({ input, home }, "nav", timers);
    let pressed = 0;
    opening.input.subscribe((event) => {
      if (event.pressed) pressed += 1;
    });
    for (let i = 0; i < 30; i++) later.shift()?.();
    expect(pressed).toBe(60);
    ready = true;
    opening.home.overlay?.({ closed: (reason: string) => told.push(reason) } as never);
    later.shift()?.();
    expect(later).toEqual([]);
    options.closed?.("left");
    expect(told).toEqual(["left"]);
    expect(later).toHaveLength(1);
  });

  it("presses again once the Home closes it on its own", () => {
    const later: (() => void)[] = [];
    const timers = {
      set: (_ms: number, then: () => void) => {
        later.push(then);
        return () => {};
      },
    };
    let closed = 0;
    const home = {
      overlay: () => ({
        close: () => {
          closed += 1;
        },
      }),
    } as never;
    const input = { subscribe: () => () => {} };
    const opening = pressedUntilShown({ input, home }, "nav", timers);
    opening.input.subscribe(() => {});
    later.shift()?.();
    const made = opening.home.overlay?.({ content: () => null });
    later.shift()?.();
    expect(later).toEqual([]);
    made?.close();
    expect(closed).toBe(1);
    expect(later).toHaveLength(1);
  });
});

describe("the start of a QA build", () => {
  it("stores nothing and takes the invented year only when asked", () => {
    expect(qaStart({})).toEqual({ fixtureBuild: true, sampleHistory: undefined });
    expect(typeof qaStart({ SAMPLE_YEAR: "1" }).sampleHistory).toBe("function");
    expect(typeof qaStart({ REWIND_EMPTY: "1" }).sampleHistory).toBe("function");
  });

  it("makes the panel and the Home fail under their flags", () => {
    expect(qaScreens({}, { FORCE_QAM_ERROR: "1", FORCE_HOME_CRASH: "1" }).failing).toEqual(["panel", "home"]);
    expect(qaScreens({}, {}).failing).toEqual([]);
  });

  it("forces a party present or absent", () => {
    expect(forcedParty("tabs", { FORCE_TABMASTER: "present" })).toBe(true);
    expect(forcedParty("cloud", { FORCE_UNIFIDECK: "absent" })).toBe(false);
    expect(forcedParty("badges", {})).toBeUndefined();
  });

  it("leaves its readings by name on the client's global object, and takes each away", () => {
    const scope: Record<string, Record<string, () => unknown> | undefined> = {};
    const unread = qaRead(scope, "measures", () => ({ rendersPerMinute: 3 }));
    const other = qaRead(scope, "other", () => 1);
    expect(scope.__DECK_SHELVES_QA__?.measures?.()).toEqual({ rendersPerMinute: 3 });
    unread();
    expect(Object.keys(scope.__DECK_SHELVES_QA__ ?? {})).toEqual(["other"]);
    other();
    expect(scope.__DECK_SHELVES_QA__).toEqual({});
  });

  it("logs that it writes nothing, and the sample lines asked for", () => {
    const lines: string[] = [];
    const log = { ...quietLog, info: (m: string) => lines.push(m), warn: (m: string) => lines.push(m) };
    qaLog({ ...log, error: (m: string) => lines.push(m) }, { LOG_LINES: "1" });
    expect(lines[0]).toBe("QA flags on: nothing is written");
    expect(lines).toHaveLength(41);
  });
});
