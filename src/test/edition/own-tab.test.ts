import type { CoreStart } from "@deck-shelves/core/integrations";
import type {
  ClientPlaces,
  QuickAccessTab,
  QuickAccessTabContent,
  QuickAccessTabState,
} from "@open-gaming-tools/steam";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type Activation,
  installOwnTab,
  OWN_KEY,
  ownTabWhileHeld,
  settingActivation,
} from "../../ports/own-tab";

function logOf() {
  const lines: string[] = [];
  const log = {
    debug() {},
    info: (message: string) => void lines.push(`info ${message}`),
    warn: (message: string) => void lines.push(`warn ${message}`),
    error: (message: string) => void lines.push(`error ${message}`),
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

/** A stand-in for the package's tab: what it was shown, the state it answers, and its listeners,
 *  told on each change of state. */
function tabDouble(answer: QuickAccessTabState = "shown") {
  const shown: QuickAccessTabContent[] = [];
  const calls: string[] = [];
  const state = { now: "off" as QuickAccessTabState, answer };
  const listeners = new Set<(state: QuickAccessTabState) => void>();
  const become = (next: QuickAccessTabState) => {
    if (next === state.now) return;
    state.now = next;
    for (const listener of Array.from(listeners)) listener(next);
  };
  const tab: QuickAccessTab = {
    key: OWN_KEY,
    show(content) {
      shown.push(content);
      calls.push("show");
      become(state.answer);
      return state.now;
    },
    remove() {
      calls.push("remove");
      become("off");
    },
    state: () => state.now,
    subscribe(onState) {
      listeners.add(onState);
      return () => void listeners.delete(onState);
    },
  };
  return { tab, shown, calls, state, become, listeners };
}

const PLACES = {} as ClientPlaces;
const NOT_UP = "info Quick Access tab: the menu's panel is not up yet; the tab shows when it is";

function installed(initial?: boolean, answer?: QuickAccessTabState) {
  const option = optionOf(initial);
  const double = tabDouble(answer);
  const { lines, log } = logOf();
  const panel = vi.fn(() => createElement("div", null, "panel"));
  const made: ClientPlaces[] = [];
  const uninstall = installOwnTab({
    title: () => "Deck Shelves",
    icon: createElement("svg"),
    panel,
    activation: option.activation,
    places: PLACES,
    log,
    make(places) {
      made.push(places);
      return double.tab;
    },
  });
  return { ...double, option, lines, panel, made, uninstall };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the own tab", () => {
  it("keeps the key it had in 3.4", () => {
    expect(OWN_KEY).toBe(4127);
  });

  it("shows once the option is known and on, with its name, icon and the panel built once", () => {
    const t = installed(true);
    expect(t.made).toEqual([PLACES]);
    expect(t.calls).toEqual(["show"]);
    expect(t.shown[0]?.label).toBe("Deck Shelves");
    expect(t.state.now).toBe("shown");
    t.option.set(true);
    t.option.set(false);
    t.option.set(true);
    expect(t.calls).toEqual(["show", "remove", "show"]);
    expect(t.shown[1]?.panel).toBe(t.shown[0]?.panel);
    expect(t.panel).toHaveBeenCalledTimes(1);
    expect(t.lines).toEqual(["info Quick Access tab: shown", "info Quick Access tab: off"]);
  });

  it("stays out while the option is unknown or off, and leaves when it goes off", () => {
    const t = installed();
    expect(t.calls).toEqual([]);
    t.option.set(false);
    expect(t.calls).toEqual([]);
    t.option.set(true);
    t.option.set(false);
    expect(t.calls).toEqual(["show", "remove"]);
    expect(t.state.now).toBe("off");
  });

  it("says once where it stands when it cannot show", () => {
    for (const [answer, line] of [
      ["not-found", NOT_UP],
      ["key-taken", "warn Quick Access tab: another entry holds its key"],
      ["newer-copy", "info Quick Access tab: a newer copy shows it"],
    ] as const) {
      const t = installed(true, answer);
      t.option.set(false);
      t.option.set(true);
      expect(t.lines).toEqual([line, "info Quick Access tab: off"]);
      t.uninstall();
    }
  });

  it("says each state the tab comes to later, once", () => {
    const t = installed(true, "not-found");
    t.become("shown");
    t.become("not-found");
    t.become("shown");
    expect(t.lines).toEqual([NOT_UP, "info Quick Access tab: shown"]);
  });

  it("comes off for good when uninstalled, and no longer follows the option or the tab", () => {
    const t = installed(true, "not-found");
    t.uninstall();
    t.become("shown");
    expect(t.calls).toEqual(["show", "remove"]);
    expect(t.option.listeners.size).toBe(0);
    expect(t.listeners.size).toBe(0);
    expect(t.lines).toEqual([NOT_UP]);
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
