// @vitest-environment jsdom
import type { SidecarTab } from "@deck-shelves/core";
import type {
  ClientPlaces,
  QuickAccessArea,
  QuickAccessSpace,
  QuickAccessSpaceState,
  SpaceRefusal,
} from "@open-gaming-tools/steam";
import { act, createElement, type ReactNode, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { moveTo } from "../../client/focus";
import { quickAccess } from "../../ports/quick-access";
import { sidecar } from "../../ports/sidecar";
import { ROOT } from "../../ports/sidecar/column";
import { padCodes } from "../../ports/sidecar/gestures";
import { panelMenus } from "../../ports/sidecar/menus";
import { bindDom } from "./client-dom";
import { quietLog } from "./fake-loader";
import { BUTTONS, fakeNavigation, focusTarget, pad } from "./fake-navigation";

// One per body drawn, in the order they were drawn.
let views: ((seen: boolean) => void)[] = [];

beforeEach(() => {
  bindDom();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        views.push((seen) => tell([{ isIntersecting: seen }]));
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  views = [];
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  document.documentElement.removeAttribute("data-deck-shelves-column-list");
});

const DECK = { left: 348, width: 506, height: 454 };

/** The room beside the panel, as the client would open and end it. */
function fakeRoom(refusals: SpaceRefusal[] = []) {
  const listeners = new Set<() => void>();
  const s = { state: "closed" as QuickAccessSpaceState, area: null as QuickAccessArea | null };
  const undone: number[] = [];
  const tell = () => {
    for (const listener of Array.from(listeners)) listener();
  };
  const placed = (box: Omit<QuickAccessArea, "document">) => {
    s.area = { document, ...box };
    tell();
  };
  const end = () => {
    if (s.state === "closed") return;
    s.state = "closed";
    s.area = null;
    tell();
  };
  const space: QuickAccessSpace = {
    open() {
      const reason = refusals.shift();
      if (reason) return { ok: false, reason };
      s.state = "open";
      placed(DECK);
      return {
        ok: true,
        undo: () => {
          if (s.state !== "closed") undone.push(1);
          end();
        },
      };
    },
    area: () => s.area,
    state: () => s.state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  return { space, s, undone, end, placed, listeners };
}

type FakeRoom = ReturnType<typeof fakeRoom>;

interface Menu {
  readonly content: ReactNode;
  Show(): void;
  Hide(): void;
}

/** The panel's own menu manager: one menu at a time, drawn in a layer of the panel's page. */
function fakeManager() {
  const layer = createRoot(document.body.appendChild(document.createElement("div")));
  const listeners = new Set<() => void>();
  const made: Menu[] = [];
  const state: { active?: Menu } = {};
  const show = (menu: Menu | undefined) => {
    state.active = menu;
    layer.render(menu?.content ?? null);
    for (const listener of Array.from(listeners)) listener();
  };
  const manager = {
    m_ActiveMenu: undefined,
    m_callbacksMenusChanged: {},
    get ActiveMenu() {
      return state.active;
    },
    OnMenusChanged: {
      Register(listener: () => void) {
        listeners.add(listener);
        return { Unregister: () => listeners.delete(listener) };
      },
    },
    CreateContextMenuInstance(content: ReactNode) {
      const menu: Menu = {
        content,
        Show: () => show(menu),
        Hide: () => (state.active === menu ? show(undefined) : undefined),
      };
      made.push(menu);
      return menu;
    },
  };
  return { manager, made, state, show };
}

type FakeManager = ReturnType<typeof fakeManager>;

// The component that holds the panel's browser view and its window, with the manager below it.
function PanelHost(props: { manager: unknown; children: ReactNode }) {
  useState(() => ({ m_browserView: {}, m_viewWindow: {} }));
  return createElement(Keeper, props);
}

function Keeper(props: { manager: unknown; children: ReactNode }) {
  useRef(props.manager);
  return props.children;
}

function placesDouble() {
  const read = vi.fn(async () => ({}));
  const places = { quickAccess: null, read, subscribe: () => () => {} };
  return { places: places as unknown as ClientPlaces, read };
}

interface Given {
  manager?: FakeManager;
  room?: FakeRoom;
  settings?: Readonly<Record<string, unknown>>;
}

function tabOf(navigation: ReturnType<typeof fakeNavigation>, id = "general"): SidecarTab {
  const Focusable = focusTarget(navigation);
  return {
    id,
    title: id === "general" ? "Settings" : id,
    content: () =>
      createElement(
        "div",
        null,
        createElement(Focusable, { className: "row" }, "a row"),
        createElement(Focusable, { role: "slider" }, "a slider"),
      ),
  };
}

async function drawn(given: Given = {}) {
  const navigation = fakeNavigation();
  const { places, read } = placesDouble();
  const room = given.room ?? fakeRoom();
  const warned: unknown[] = [];
  const clientMenu = vi.fn();
  const ui = { focus: { FocusTarget: focusTarget(navigation), buttonCodes: BUTTONS, moveTo } };
  const side = sidecar({
    ui: () => ui,
    codes: () => BUTTONS,
    places,
    shown: () => qa.shown(),
    clientMenu: () => clientMenu,
    log: { ...quietLog, warn: (_message: string, context?: unknown) => warned.push(context) },
    space: room.space,
  });
  const qa = quickAccess(side.Beside);
  side.follow(() => given.settings);
  const heard: boolean[] = [];
  side.port.subscribeOpen((open) => heard.push(open));
  side.port.tabs([tabOf(navigation)], { backLabel: "Back" });
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const host = given.manager && { manager: given.manager.manager, children: qa.content };
  await act(async () => root.render(host ? createElement(PanelHost, host) : qa.content));
  return { side, qa, container, root, heard, read, navigation, room, warned, clientMenu };
}

type Drawn = Awaited<ReturnType<typeof drawn>>;

async function shownAndOpen(d: Drawn, tab?: string) {
  await act(async () => views[0]?.(true));
  await act(async () => d.side.port.open?.(tab));
}

const columnBox = () => document.body.querySelector<HTMLElement>(".sh-sidecar-column");
const row = () => columnBox()?.querySelector<HTMLElement>(".row") ?? null;
const titles = () =>
  Array.from(columnBox()?.querySelectorAll('[role="tab"]') ?? [], (tab) => tab.textContent);

describe("the column beside the panel", () => {
  it("opens the room beside the panel, draws inside the panel, gives it back once", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    expect(d.room.s.state).toBe("open");
    expect(columnBox()?.textContent).toContain("a row");
    expect(d.container.querySelector(".sh-sidecar-column")).toBe(columnBox());
    await act(async () => d.side.port.close?.());
    await act(async () => d.side.port.close?.());
    expect([d.room.undone, d.heard, columnBox()]).toEqual([[1], [true, false], null]);
    await act(async () => d.root.unmount());
  });

  it("opens only while the panel shows", async () => {
    const d = await drawn();
    await act(async () => d.side.port.open?.());
    expect([d.room.s.state, d.heard]).toEqual(["closed", []]);
    await act(async () => d.root.unmount());
  });

  it("is marked closed when the client ends the room, and gives back nothing", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    await act(async () => d.room.end());
    expect([d.heard, d.room.undone, columnBox()]).toEqual([[true, false], [], null]);
    await act(async () => d.root.unmount());
  });

  it("closes when the panel leaves the screen", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    await act(async () => views[0]?.(false));
    expect([d.heard, d.room.undone]).toEqual([[true, false], [1]]);
    await act(async () => d.root.unmount());
  });

  it("stays closed and says why when the client keeps the room", async () => {
    const d = await drawn({ room: fakeRoom(["taken"]) });
    await shownAndOpen(d);
    expect([d.heard, d.warned, columnBox()]).toEqual([[], [{ reason: "taken" }], null]);
    await act(async () => d.root.unmount());
  });

  it("reads the panel's box once when it was not found, and asks again", async () => {
    const d = await drawn({ room: fakeRoom(["not-found", "not-found"]) });
    await shownAndOpen(d);
    await act(async () => undefined);
    expect([d.read.mock.calls.length, d.warned]).toEqual([1, [{ reason: "not-found" }]]);
    await act(async () => d.side.port.open?.());
    expect([d.read.mock.calls.length, d.heard]).toEqual([1, [true]]);
    await act(async () => d.root.unmount());
  });

  it("draws the tabs put, those put next in their place, and none once taken out", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    expect(titles()).toEqual(["Settings"]);
    let remove = () => {};
    await act(async () => {
      remove = d.side.port.tabs([tabOf(d.navigation, "one"), tabOf(d.navigation, "two")]);
    });
    expect(titles()).toEqual(["one", "two"]);
    await act(async () => remove());
    expect(titles()).toEqual([]);
    await act(async () => d.root.unmount());
  });

  it("labels its back control with the text put with the tabs, and again when they are put again", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    expect(columnBox()?.querySelector('[aria-label="Back"]')).not.toBeNull();
    await act(async () => void d.side.port.tabs([tabOf(d.navigation)], { backLabel: "Voltar" }));
    expect(columnBox()?.querySelector('[aria-label="Voltar"]')).not.toBeNull();
    await act(async () => d.root.unmount());
  });

  it("opens on the tab asked for, and moves to another without a second room", async () => {
    const d = await drawn();
    d.side.port.tabs([tabOf(d.navigation, "one"), tabOf(d.navigation, "two")]);
    await shownAndOpen(d, "two");
    const selected = () => columnBox()?.querySelector('[aria-selected="true"]')?.textContent;
    expect(selected()).toBe("two");
    await act(async () => d.side.port.open?.("one"));
    expect([selected(), d.heard, d.room.undone]).toEqual(["one", [true], []]);
    await act(async () => d.root.unmount());
  });

  it("puts the focus on the body's first control once it is drawn", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    expect(document.activeElement).toBe(row());
    await act(async () => d.root.unmount());
  });

  it("lays the body's rows out top to bottom, so the D-pad moves between them", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const group = row()?.parentElement?.closest("[tabindex]");
    expect(group?.getAttribute("data-flow")).toBe("column");
    await act(async () => d.root.unmount());
  });

  it("ends a vertical move at its edges, so the panel behind keeps its place", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const frame = columnBox()?.querySelector("[data-edges]");
    expect(frame?.contains(row())).toBe(true);
    await act(async () => d.root.unmount());
  });

  it("keeps the body's content a row's side inset from the column's edges", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const body = row()?.closest(".sh-sidecar__body");
    expect(body?.classList.contains("sh-sidecar__body--inset")).toBe(true);
    await act(async () => d.root.unmount());
  });

  it("puts the side panel right in the column's content, which sizes it", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const panel = columnBox()?.querySelector(".sh-sidecar");
    expect(panel?.parentElement?.classList.contains("sh-sidecar-column__content")).toBe(true);
    await act(async () => d.root.unmount());
  });

  it("adds no rule of its own to the panel's page but the one for lists", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const rules = Array.from(d.container.querySelectorAll("style"), (style) => style.textContent);
    expect([rules.length > 0, rules.some((rule) => rule?.includes(ROOT))]).toEqual([true, false]);
    await act(async () => d.root.unmount());
  });

  it("sits in the room's box and follows it, whatever the screen", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const boxOf = () => {
      const style = columnBox()?.style;
      return style && [style.left, style.top, style.width, style.height];
    };
    expect(boxOf()).toEqual(["348px", "0px", "506px", "454px"]);
    await act(async () => d.room.placed({ left: 522, width: 759, height: 681 }));
    expect(boxOf()).toEqual(["522px", "0px", "759px", "681px"]);
    await act(async () => d.room.placed({ left: 348, width: 932, height: 640 }));
    expect(boxOf()).toEqual(["348px", "0px", "932px", "640px"]);
    await act(async () => d.root.unmount());
  });
});

describe("closing the column from inside it", () => {
  it("closes on B, which goes no further", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const inner = pad(row() as HTMLElement, "vgp_onbuttondown", { button: BUTTONS.CANCEL });
    expect(inner.defaultPrevented).toBe(true);
    await act(async () => undefined);
    expect([d.heard, d.room.undone]).toEqual([[true, false], [1]]);
    await act(async () => d.root.unmount());
  });

  it("closes from its back control", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const back = columnBox()?.querySelector<HTMLElement>('[aria-label="Back"]');
    await act(async () => back?.click());
    expect(d.heard).toEqual([true, false]);
    await act(async () => d.root.unmount());
  });

  async function leftOut(d: Drawn) {
    vi.useFakeTimers();
    await shownAndOpen(d);
    pad(row() as HTMLElement, "vgp_ondirection", { button: BUTTONS.DIR_LEFT });
    d.container.appendChild(document.createElement("button")).focus();
    await act(async () => vi.advanceTimersByTime(10));
  }

  it("closes when a left press takes the focus out of it", async () => {
    const d = await drawn();
    await leftOut(d);
    expect(d.heard).toEqual([true, false]);
    await act(async () => d.root.unmount());
  });

  it("takes the focus back where it was opened from when a left press leaves it", async () => {
    const d = await drawn();
    const opener = d.container.appendChild(document.createElement("button"));
    d.navigation.node(opener);
    opener.focus();
    await leftOut(d);
    expect([d.heard, document.activeElement]).toEqual([[true, false], opener]);
    await act(async () => d.root.unmount());
  });

  it("keeps the focus in when the user changed the combination that closes it", async () => {
    const d = await drawn({ settings: { buttonBindings: { navSidecarClose: "L1" } } });
    await leftOut(d);
    expect([d.heard, document.activeElement]).toEqual([[true], row()]);
    await act(async () => d.root.unmount());
  });
});

describe("a list asked from the column", () => {
  const list = () => createElement("ul", { className: "list" });

  it("opens in the panel over the column, which stays open, and the focus comes back", async () => {
    vi.useFakeTimers();
    const manager = fakeManager();
    const d = await drawn({ manager });
    await shownAndOpen(d);
    const control = row() as HTMLElement;
    await act(async () => void d.side.openMenu(list(), control));
    expect(manager.state.active).toBe(manager.made[0]);
    expect(document.documentElement.getAttribute("data-deck-shelves-column-list")).toBe("1");
    (document.activeElement as HTMLElement | null)?.blur();
    await act(async () => manager.show(undefined));
    await act(async () => vi.advanceTimersByTime(10));
    expect(document.documentElement.hasAttribute("data-deck-shelves-column-list")).toBe(false);
    expect([document.activeElement, d.heard, d.clientMenu.mock.calls]).toEqual([
      control,
      [true],
      [],
    ]);
    await act(async () => d.root.unmount());
  });

  it("closes when the room ends right after a list went, asking for no other", async () => {
    vi.useFakeTimers();
    const manager = fakeManager();
    const d = await drawn({ manager });
    const opens = vi.spyOn(d.room.space, "open");
    await shownAndOpen(d);
    await act(async () => void d.side.openMenu(list(), row()));
    await act(async () => manager.show(undefined));
    await act(async () => d.room.end());
    await act(async () => vi.advanceTimersByTime(10));
    expect([columnBox(), d.heard, opens.mock.calls.length]).toEqual([null, [true, false], 1]);
    await act(async () => d.root.unmount());
  });

  it("goes to the client's call outside the column or without the panel's manager", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const outside = d.container.appendChild(document.createElement("button"));
    const one = list();
    d.side.openMenu(one, outside);
    d.side.openMenu(one, row());
    expect(d.clientMenu.mock.calls).toEqual([
      [one, outside],
      [one, row()],
    ]);
    await act(async () => d.root.unmount());
  });

  it("is hidden, and the room given back, when the bindings stop", async () => {
    const manager = fakeManager();
    const d = await drawn({ manager });
    await shownAndOpen(d);
    await act(async () => void d.side.openMenu(list(), row()));
    await act(async () => d.side.stop());
    expect([manager.state.active, d.room.undone, d.room.listeners.size]).toEqual([
      undefined,
      [1],
      0,
    ]);
    await act(async () => d.root.unmount());
  });
});

describe("opening the column from the panel's right edge", () => {
  async function pressedTwice(d: Drawn) {
    const control = document.createElement("button");
    d.container.firstElementChild?.appendChild(control);
    control.focus();
    pad(control, "vgp_onbuttondown", { button: BUTTONS.DIR_RIGHT });
    pad(control, "vgp_onbuttondown", { button: BUTTONS.DIR_RIGHT });
    await act(async () => vi.advanceTimersByTime(100));
  }

  it("opens on the second right press on the rightmost control", async () => {
    vi.useFakeTimers();
    const d = await drawn();
    await act(async () => views[0]?.(true));
    await pressedTwice(d);
    expect(d.heard).toEqual([true]);
    await act(async () => d.root.unmount());
  });

  it("leaves it to the core when the user changed the combination", async () => {
    vi.useFakeTimers();
    const d = await drawn({ settings: { buttonBindings: { navSidecarOpen: "R1+R1" } } });
    await act(async () => views[0]?.(true));
    await pressedTwice(d);
    expect(d.heard).toEqual([]);
    await act(async () => d.root.unmount());
  });

  it("opens with the default saved, and leaves it to the core when the user turned it off", async () => {
    vi.useFakeTimers();
    const saved = await drawn({
      settings: { buttonBindings: { navSidecarOpen: "DPAD_RIGHT+DPAD_RIGHT" } },
    });
    await act(async () => views[0]?.(true));
    await pressedTwice(saved);
    expect(saved.heard).toEqual([true]);
    await act(async () => saved.root.unmount());

    const off = await drawn({ settings: { buttonBindingsDisabled: ["navSidecarOpen"] } });
    await act(async () => views.at(-1)?.(true));
    await pressedTwice(off);
    expect(off.heard).toEqual([]);
    await act(async () => off.root.unmount());
  });

  it("hears nothing once the panel is gone", async () => {
    vi.useFakeTimers();
    const d = await drawn();
    await act(async () => views[0]?.(true));
    await act(async () => views[0]?.(false));
    await pressedTwice(d);
    expect(d.heard).toEqual([]);
    await act(async () => d.root.unmount());
  });
});

describe("the column's gestures and the panel's manager", () => {
  it("read the pad's number from the loader's table", () => {
    expect(padCodes(BUTTONS)).toEqual({ right: 12 });
    expect(padCodes(undefined)).toEqual({});
  });

  it("find the manager below the panel's host, never beside it or outside a panel", async () => {
    const { manager } = fakeManager();
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    const inside = createElement("i", { id: "inside" });
    const outside = createElement("u", { id: "beside" });
    const beside = createElement(Keeper, { manager, children: outside });
    const host = createElement(PanelHost, { manager, children: inside });
    await act(async () => root.render(createElement("div", null, host, beside)));
    const found = panelMenus(container.querySelector("#inside") as Element);
    expect(found?.active()).toBeUndefined();
    expect(panelMenus(container.querySelector("#beside") as Element)).toBeUndefined();
    expect(panelMenus(document.body)).toBeUndefined();
    await act(async () => root.unmount());
  });
});
