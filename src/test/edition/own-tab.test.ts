// @vitest-environment jsdom
import type { CoreStart } from "@deck-shelves/core/integrations";
import { createElement, memo } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type Activation,
  installOwnTab,
  ownTabWhileHeld,
  settingActivation,
} from "../../ports/own-tab";
import { fakeMenu, type FakeMenu, type Item, PERF } from "./fake-menu";

const OWN_KEY = 4127;
const ROLE = Symbol.for("deck-shelves/own-tab");

interface Lines {
  info: string[];
  warn: string[];
  error: string[];
}

function logOf() {
  const lines: Lines = { info: [], warn: [], error: [] };
  const log = {
    debug() {},
    info: (message: string) => void lines.info.push(message),
    warn: (message: string) => void lines.warn.push(message),
    error: (message: string) => void lines.error.push(message),
  };
  return { lines, log };
}

/** The user's option, unknown until `set` gives it. */
function optionOf(initial?: boolean) {
  const state = { value: initial };
  const listeners = new Set<() => void>();
  const activation: Activation = {
    on: () => state.value === true,
    subscribe(listener) {
      listeners.add(listener);
      if (state.value !== undefined) listener();
      return () => void listeners.delete(listener);
    },
  };
  const set = (value: boolean) => {
    state.value = value;
    for (const listener of Array.from(listeners)) listener();
  };
  return { activation, set, listeners };
}

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

let storage = memoryStorage();
const fakes: FakeMenu[] = [];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  storage = memoryStorage();
});

afterEach(() => {
  for (const fake of fakes.splice(0)) fake.unmount();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A client session, in place of the one before: its menu mounted, and its global object. */
function session() {
  for (const fake of fakes.splice(0)) fake.unmount();
  const fake = fakeMenu();
  fakes.push(fake);
  fake.mount();
  return { fake, scope: {} as object };
}

type Session = ReturnType<typeof session>;

function panelOf() {
  const made = { calls: 0 };
  const Panel = () => createElement("div", { "data-plugin-panel": "1" }, "the plugin's panel");
  const panel = () => {
    made.calls += 1;
    return createElement(Panel);
  };
  return { made, panel };
}

function install(s: Session, activation: Activation, panel = panelOf().panel) {
  const { lines, log } = logOf();
  const uninstall = installOwnTab({
    title: () => "Deck Shelves",
    icon: createElement("svg", { "data-icon": "deck-shelves" }),
    panel,
    activation,
    reach: { page: () => document, library: s.fake.library, scope: s.scope, storage },
    log,
  });
  return { uninstall, lines };
}

const isOwn = (item: Item) => Object.getOwnPropertySymbols(item).includes(ROLE);
const own = (fake: FakeMenu) => fake.lastDraw().filter(isOwn);
const keys = (fake: FakeMenu) => fake.lastDraw().map((item) => item.key);

/** Installs with the option on, lets the start-up run and opens the menu anew. */
function working(s: Session, panel = panelOf().panel) {
  const option = optionOf(true);
  const installed = install(s, option.activation, panel);
  vi.advanceTimersByTime(2000);
  s.fake.opened(false);
  s.fake.opened(true);
  return { ...installed, option };
}

describe("the own tab's entry", () => {
  it("goes right after the performance tab, with its title and icon, moving nothing else", () => {
    const s = session();
    s.fake.opened(true);
    const before = s.fake.lastDraw().slice();
    working(s);
    expect(own(s.fake)).toHaveLength(1);
    expect(keys(s.fake)).toEqual([0, 3, 4, PERF, OWN_KEY, 7, 6]);
    expect(s.fake.lastDraw().filter((item) => !isOwn(item))).toEqual(before);
    const button = s.fake.menu.page.getElementById(`quickaccess_tab_${OWN_KEY}`);
    expect(button?.getAttribute("aria-label")).toBe("Deck Shelves");
    expect(button?.querySelector("svg[data-icon]")).not.toBeNull();
  });

  it("goes last where the client lists no performance tab", () => {
    const s = session();
    s.fake.menu.perf = false;
    working(s);
    expect(keys(s.fake).at(-1)).toBe(OWN_KEY);
  });

  it("takes the mounted view among the module variables, past another memo view", () => {
    const s = session();
    s.fake.vars.unshift(memo(() => null));
    const { lines } = working(s);
    expect(own(s.fake)).toHaveLength(1);
    expect(lines.warn).toEqual([]);
  });

  it("builds the panel once, the same entry in every list, the panel mounted once", () => {
    const s = session();
    const panel = panelOf();
    working(s, panel.panel);
    s.fake.menu.remembered = OWN_KEY;
    s.fake.renderRoot();
    const first = own(s.fake)[0];
    for (const on of [true, false, true]) s.fake.voice(on);
    s.fake.opened(false);
    s.fake.opened(true);
    expect(own(s.fake)[0]).toBe(first);
    expect(keys(s.fake)[0]).toBe(2);
    expect(panel.made.calls).toBe(1);
    expect(s.fake.container.ownerDocument.querySelectorAll("[data-plugin-panel]")).toHaveLength(0);
    expect(s.fake.menu.page.querySelectorAll("[data-plugin-panel]")).toHaveLength(1);
  });

  it("adds none where another party's entry has its key, or the client already names it", () => {
    const taken = session();
    taken.fake.menu.party = { key: OWN_KEY, panel: null };
    const first = working(taken);
    expect([own(taken.fake), first.lines.warn.length]).toEqual([[], 1]);
    const named = session();
    named.fake.menu.table[OWN_KEY] = "Someone";
    const second = working(named);
    expect([own(named.fake), second.lines.warn.length]).toEqual([[], 1]);
  });
});

describe("the own tab's activation", () => {
  it("touches nothing of the client's before the option is known, or while it is off", () => {
    const s = session();
    const unknown = optionOf();
    const findVar = vi.spyOn(s.fake.library, "findVar");
    install(s, unknown.activation);
    vi.advanceTimersByTime(60_000);
    expect([findVar.mock.calls.length, vi.getTimerCount()]).toEqual([0, 0]);
    unknown.set(false);
    vi.advanceTimersByTime(60_000);
    s.fake.opened(true);
    expect([findVar.mock.calls.length, vi.getTimerCount(), own(s.fake)]).toEqual([0, 0, []]);
  });

  it("leaves the lists when turned off, and comes back when turned on in the same start", () => {
    const s = session();
    const { option } = working(s);
    option.set(false);
    s.fake.opened(false);
    s.fake.opened(true);
    expect(own(s.fake)).toEqual([]);
    option.set(true);
    s.fake.opened(false);
    s.fake.opened(true);
    expect(own(s.fake)).toHaveLength(1);
  });

  it("turned on in a start that began with it off, waits for the next start", () => {
    const s = session();
    const option = optionOf(false);
    install(s, option.activation);
    option.set(true);
    vi.advanceTimersByTime(5000);
    s.fake.opened(true);
    expect([own(s.fake), vi.getTimerCount()]).toEqual([[], 0]);
  });

  it("gives up 30 s after the option came on without the client's menu, once", () => {
    const s = session();
    s.fake.unmount();
    const { lines } = install(s, optionOf(true).activation);
    vi.advanceTimersByTime(60_000);
    expect([lines.warn.length, vi.getTimerCount()]).toEqual([1, 0]);
  });
});

describe("uninstalling the own tab", () => {
  function typesOf(s: Session) {
    return { view: Reflect.get(s.fake.View, "type"), root: s.fake.MenuRoot };
  }

  it("puts back what it changed, and the entry is gone at the next opening", () => {
    const s = session();
    const before = typesOf(s);
    const { uninstall } = working(s);
    expect(Reflect.get(s.fake.View, "type")).not.toBe(before.view);
    uninstall();
    uninstall();
    expect(typesOf(s)).toEqual(before);
    s.fake.opened(false);
    s.fake.opened(true);
    expect([own(s.fake), vi.getTimerCount()]).toEqual([[], 0]);
  });

  it("leaves a newer copy's tab in place, the older one stepping down", () => {
    const s = session();
    const older = working(s);
    vi.advanceTimersByTime(10);
    const newer = working(s);
    s.fake.renderRoot();
    expect(own(s.fake)).toHaveLength(1);
    older.uninstall();
    s.fake.opened(false);
    s.fake.opened(true);
    expect(own(s.fake)).toHaveLength(1);
    newer.uninstall();
    s.fake.opened(false);
    s.fake.opened(true);
    expect(own(s.fake)).toEqual([]);
  });
});

describe("the own tab's crash guard", () => {
  // A draw counts as completed once the render has committed and the tasks after it ran.
  const settled = () => Promise.resolve().then(() => undefined);

  // A session whose strip throws while it draws the entry, the client going on without it.
  async function failed() {
    const s = session();
    s.fake.menu.crashOn = isOwn;
    working(s);
    await settled();
  }

  async function completed() {
    const s = session();
    const run = working(s);
    await settled();
    return { s, ...run };
  }

  it("pauses after two sessions whose draw did not complete, and says how to end it", async () => {
    await failed();
    await failed();
    const { s, lines } = await completed();
    expect(own(s.fake)).toEqual([]);
    expect(lines.warn.join(" ")).toContain("turn the tab off and on again");
  });

  it("does not pause for one failure, or for a session whose draw completed", async () => {
    await failed();
    await completed();
    await failed();
    const { s } = await completed();
    expect(own(s.fake)).toHaveLength(1);
  });

  it("ends the pause when the option is turned off and on", async () => {
    await failed();
    await failed();
    (await completed()).option.set(false);
    const { s } = await completed();
    expect(own(s.fake)).toHaveLength(1);
  });

  it("keeps errors of what it was given away from the client", () => {
    const s = session();
    const { lines } = working(s, () => {
      throw new Error("no panel");
    });
    expect([own(s.fake), keys(s.fake)]).toEqual([[], [0, 3, 4, PERF, 7, 6]]);
    expect(lines.error).toHaveLength(1);
  });
});

describe("the own tab's option, from the settings", () => {
  function storeOf(read: boolean) {
    const state = { read, doc: undefined as Record<string, unknown> | undefined };
    const listeners = new Set<() => void>();
    const fileListeners = new Set<() => void>();
    const tell = (all: Set<() => void>) => {
      for (const listener of Array.from(all)) listener();
    };
    const store = {
      current: () => state.doc,
      subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      fileRead: () => state.read,
      onFileRead(listener: () => void) {
        fileListeners.add(listener);
        return () => {};
      },
      readFile: vi.fn(),
    };
    const show = (doc: Record<string, unknown>) => {
      state.doc = doc;
      tell(listeners);
    };
    const markRead = () => {
      state.read = true;
      tell(fileListeners);
    };
    type Store = NonNullable<CoreStart["features"]>["store"];
    return { store: store as unknown as Store, show, markRead, readFile: store.readFile };
  }

  it("is known once the settings file is read, never on the document shown before", () => {
    const fake = storeOf(false);
    const heard: boolean[] = [];
    const option = settingActivation(fake.store);
    option.subscribe(() => heard.push(option.on()));
    expect(fake.readFile).toHaveBeenCalledTimes(1);
    fake.show({ ownQamTabEnabled: true });
    expect(heard).toEqual([]);
    fake.markRead();
    fake.show({ ownQamTabEnabled: false });
    expect(heard).toEqual([true, false]);
  });

  it("counts the local copy after 10 s without the file", () => {
    const fake = storeOf(false);
    const heard: boolean[] = [];
    const option = settingActivation(fake.store);
    option.subscribe(() => heard.push(option.on()));
    vi.advanceTimersByTime(10_000);
    expect(heard).toEqual([]);
    fake.show({ ownQamTabEnabled: true });
    expect(heard).toEqual([true]);
  });
});

describe("the own tab among the plugin's copies", () => {
  function startOf() {
    const state = { holds: true };
    const listeners = new Set<() => void>();
    const store = {
      current: () => undefined,
      subscribe: () => () => {},
      fileRead: () => true,
      onFileRead: () => () => {},
      readFile() {},
    };
    const start = {
      features: { store },
      copies: {
        holds: () => state.holds,
        subscribe(listener: () => void) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
    };
    const set = (holds: boolean) => {
      state.holds = holds;
      for (const listener of Array.from(listeners)) listener();
    };
    return { start: start as unknown as CoreStart, set };
  }

  it("is installed while this copy holds the tab, out when it does not and at the end", () => {
    const { start, set } = startOf();
    const events: string[] = [];
    const install = () => {
      events.push("install");
      return () => void events.push("uninstall");
    };
    const stop = ownTabWhileHeld(start, install);
    set(false);
    set(false);
    set(true);
    stop();
    expect(events).toEqual(["install", "uninstall", "install", "uninstall"]);
  });

  it("is never installed without the settings", () => {
    const install = vi.fn(() => () => {});
    const start = { copies: { holds: () => true, subscribe: () => () => {} } };
    ownTabWhileHeld(start as unknown as CoreStart, install)();
    expect(install).not.toHaveBeenCalled();
  });
});
