// @vitest-environment jsdom
import type { SidecarTab } from "@deck-shelves/core";
import type { ClientPlaces } from "@open-gaming-tools/steam";
import { act, createElement, type ReactNode, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { quickAccess } from "../../ports/quick-access";
import { sidecar } from "../../ports/sidecar";
import { placeOf } from "../../ports/sidecar/frame";
import { leftPressCloses, padCodes } from "../../ports/sidecar/gestures";
import { panelMenus } from "../../ports/sidecar/menus";
import { quietLog } from "./fake-loader";
import { BUTTONS, fakeNavigation, focusTarget, pad } from "./fake-navigation";

// One per body drawn, in the order they were drawn.
let views: ((seen: boolean) => void)[] = [];

beforeEach(() => {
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
  document.documentElement.removeAttribute("data-ds-sidecar-list");
});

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
  const tell = () => {
    for (const listener of Array.from(listeners)) listener();
  };
  const show = (menu: Menu | undefined) => {
    state.active = menu;
    layer.render(menu?.content ?? null);
    tell();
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

const MEASURE = { shown: true, wide: false, narrow: 348, window: { width: 854, height: 454 } };

function placesDouble(box = true) {
  const read = vi.fn(async () => ({}));
  const quickAccessBox = { element: () => null, panelDocument: () => null, measure: () => MEASURE };
  const places = { quickAccess: box ? quickAccessBox : null, read, subscribe: () => () => {} };
  return { places: places as unknown as ClientPlaces, read };
}

interface Given {
  manager?: FakeManager;
  box?: boolean;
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
  const { places, read } = placesDouble(given.box !== false);
  const Focusable = focusTarget(navigation);
  const side = sidecar({
    focus: () => Focusable,
    codes: () => BUTTONS,
    places,
    shown: () => qa.shown(),
    log: quietLog,
  });
  const qa = quickAccess(side.Beside);
  side.follow(() => given.settings);
  const heard: boolean[] = [];
  side.port.subscribeOpen((open) => heard.push(open));
  side.port.tabs([tabOf(navigation)]);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const host = given.manager && { manager: given.manager.manager, children: qa.content };
  const body = host ? createElement(PanelHost, host) : qa.content;
  await act(async () => root.render(body));
  return { side, qa, container, root, heard, read, navigation };
}

type Drawn = Awaited<ReturnType<typeof drawn>>;

async function shownAndOpen(d: Drawn) {
  await act(async () => views[0]?.(true));
  await act(async () => d.side.port.open?.());
}

const frameIn = (scope: ParentNode) =>
  scope.querySelector<HTMLElement>(".deck-shelves-qam-sidecar");

describe("the column beside the panel", () => {
  it("opens as one menu of the panel's own manager, and closes it once", async () => {
    const manager = fakeManager();
    const d = await drawn({ manager });
    await shownAndOpen(d);
    expect(manager.made).toHaveLength(1);
    expect(manager.state.active).toBe(manager.made[0]);
    expect(frameIn(d.container)).toBeNull();
    expect(frameIn(document.body)?.textContent).toContain("a row");
    expect(d.read).not.toHaveBeenCalled();
    await act(async () => d.side.port.close?.());
    expect([manager.state.active, d.heard]).toEqual([undefined, [true, false]]);
    await act(async () => d.root.unmount());
  });

  it("opens only while the panel shows", async () => {
    const manager = fakeManager();
    const d = await drawn({ manager });
    await act(async () => d.side.port.open?.());
    expect([manager.made.length, d.heard]).toEqual([0, []]);
    await act(async () => d.root.unmount());
  });

  it("is marked closed once when the client closes its menu", async () => {
    vi.useFakeTimers();
    const manager = fakeManager();
    const d = await drawn({ manager });
    await shownAndOpen(d);
    await act(async () => manager.show(undefined));
    await act(async () => vi.advanceTimersByTime(200));
    expect(d.heard).toEqual([true, false]);
    expect(manager.made).toHaveLength(1);
    await act(async () => d.root.unmount());
  });

  it("waits under a list from inside the panel, and shows again once it closes", async () => {
    vi.useFakeTimers();
    const manager = fakeManager();
    const d = await drawn({ manager });
    await shownAndOpen(d);
    const list = { content: createElement("ul"), Show() {}, Hide() {} };
    await act(async () => manager.show(list));
    expect(document.documentElement.getAttribute("data-ds-sidecar-list")).toBe("1");
    await act(async () => manager.show(undefined));
    expect(manager.state.active).toBe(manager.made[0]);
    expect(document.documentElement.hasAttribute("data-ds-sidecar-list")).toBe(false);
    expect(d.heard).toEqual([true]);
    await act(async () => d.root.unmount());
  });

  it("is drawn inline, asking the client to widen, where the panel has no manager", async () => {
    const opener = { postMessage: vi.fn() };
    Object.defineProperty(window, "opener", { configurable: true, value: opener });
    const d = await drawn();
    await shownAndOpen(d);
    expect(frameIn(d.container)?.textContent).toContain("a row");
    await act(async () => d.side.port.close?.());
    expect(frameIn(d.container)).toBeNull();
    const messages = opener.postMessage.mock.calls.map(([data]) => data.message);
    expect(messages).toEqual(["QamFriendsExpanded", "QamFriendsHidden"]);
    await act(async () => d.root.unmount());
    Reflect.deleteProperty(window, "opener");
  });

  it("draws the tabs put, those put next in their place, and none once taken out", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const titles = () =>
      Array.from(d.container.querySelectorAll('[role="tab"]'), (tab) => tab.textContent);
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
    d.side.port.tabs([tabOf(d.navigation)], { backLabel: "Back" });
    await shownAndOpen(d);
    const back = () => d.container.querySelector(".ds-sidecar-back")?.getAttribute("title");
    expect(back()).toBe("Back");
    await act(async () => void d.side.port.tabs([tabOf(d.navigation)], { backLabel: "Voltar" }));
    expect(back()).toBe("Voltar");
    await act(async () => d.root.unmount());
  });

  it("opens on the tab asked for", async () => {
    const d = await drawn();
    d.side.port.tabs([tabOf(d.navigation, "one"), tabOf(d.navigation, "two")]);
    await act(async () => views[0]?.(true));
    await act(async () => d.side.port.open?.("two"));
    expect(d.container.querySelector('[data-active="1"]')?.textContent).toBe("two");
    await act(async () => d.root.unmount());
  });

  it("reads where the client keeps the panel's box once, when it is not found yet", async () => {
    const d = await drawn({ box: false });
    await shownAndOpen(d);
    expect(d.read).toHaveBeenCalledTimes(1);
    await act(async () => d.root.unmount());
  });
});

describe("closing the column from inside it", () => {
  const row = (d: Drawn) => frameIn(d.container)?.querySelector<HTMLElement>(".row") ?? null;

  it("closes on B, which goes no further", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const inner = pad(row(d) as HTMLElement, "vgp_onbuttondown", { button: BUTTONS.CANCEL });
    expect(inner.defaultPrevented).toBe(true);
    await act(async () => undefined);
    expect(d.heard).toEqual([true, false]);
    await act(async () => d.root.unmount());
  });

  it("closes from its back control", async () => {
    const d = await drawn();
    await shownAndOpen(d);
    const back = frameIn(d.container)?.querySelector<HTMLElement>(".ds-sidecar-back");
    await act(async () => back?.click());
    expect(d.heard).toEqual([true, false]);
    await act(async () => d.root.unmount());
  });

  it("closes on a left press that moves nothing, off a slider", async () => {
    vi.useFakeTimers();
    const d = await drawn();
    await shownAndOpen(d);
    const control = row(d) as HTMLElement;
    control.focus();
    pad(control, "vgp_onbuttondown", { button: BUTTONS.DIR_LEFT });
    await act(async () => vi.advanceTimersByTime(100));
    expect(d.heard).toEqual([true, false]);
    await act(async () => d.root.unmount());
  });

  it("stays open when the left press moved the focus, or a slider took it", async () => {
    vi.useFakeTimers();
    const d = await drawn();
    await shownAndOpen(d);
    // The column puts the focus on its first control once the client has drawn it.
    await act(async () => vi.advanceTimersByTime(100));
    expect(document.activeElement).toBe(row(d));
    const slider = frameIn(d.container)?.querySelector('[role="slider"]') as HTMLElement;
    slider.focus();
    pad(slider, "vgp_onbuttondown", { button: BUTTONS.DIR_LEFT });
    await act(async () => vi.advanceTimersByTime(100));
    pad(slider, "vgp_onbuttondown", { button: BUTTONS.DIR_LEFT });
    row(d)?.focus();
    await act(async () => vi.advanceTimersByTime(100));
    expect(d.heard).toEqual([true]);
    await act(async () => d.root.unmount());
  });

  it("leaves the left press to the core when the user changed its combination", async () => {
    vi.useFakeTimers();
    const d = await drawn({ settings: { buttonBindings: { navSidecarClose: "L1" } } });
    await shownAndOpen(d);
    row(d)?.focus();
    pad(row(d) as HTMLElement, "vgp_onbuttondown", { button: BUTTONS.DIR_LEFT });
    await act(async () => vi.advanceTimersByTime(100));
    expect(d.heard).toEqual([true]);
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

describe("where the column sits", () => {
  function boxed(left: number, width: number) {
    const element = document.body.appendChild(document.createElement("div"));
    element.getBoundingClientRect = () => new DOMRect(left, 14, width, 400);
    return element;
  }

  it("starts where the narrow panel ended and fills the window", () => {
    expect(placeOf(boxed(48, 300), { width: 854, height: 454, narrow: 348 })).toEqual({
      left: 348,
      top: 14,
      width: 506,
      height: 440,
    });
  });

  it("starts right of the main column before the narrow width is read", () => {
    const content = boxed(48, 300);
    content.id = "quickaccess_content_999";
    const main = content.appendChild(document.createElement("div"));
    main.getBoundingClientRect = () => new DOMRect(64, 30, 0, 0);
    expect(placeOf(main, { width: 854, height: 454 })).toMatchObject({ left: 348, top: 14 });
  });

  it("keeps a least size", () => {
    expect(placeOf(boxed(0, 300), { width: 400, height: 200 })).toMatchObject({
      width: 280,
      height: 320,
    });
  });
});

describe("the column's gestures and the panel's manager", () => {
  it("read the pad's numbers from the loader's table", () => {
    expect(padCodes(BUTTONS)).toEqual({ left: 11, right: 12, cancel: 2 });
    expect(padCodes(undefined)).toEqual({});
  });

  it("close the column on a left press that left it", () => {
    const column = document.createElement("div");
    const inside = column.appendChild(document.createElement("button"));
    expect(leftPressCloses(column, inside, undefined)).toBe(true);
    expect(leftPressCloses(column, inside, document.body)).toBe(true);
    expect(leftPressCloses(column, inside, inside)).toBe(true);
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
