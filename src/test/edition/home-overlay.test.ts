// @vitest-environment jsdom
import type { HomeOverlayOptions, OverlayClosed } from "@deck-shelves/core";
import { act, createElement, type ReactNode, useEffect } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { homePort } from "../../ports/home";
import { bindDom, type ClientDom } from "./client-dom";
import { fakeClient } from "./fake-client";
import { clientCard, type FakeHome, fakeHome, loaderTree, readOf, sized, TEXTS } from "./fake-home";
import { fakeLoader, quietLog } from "./fake-loader";
import { BUTTONS, CLIENT_MENU_BUTTON, fakeNavigation, focusTarget, pad } from "./fake-navigation";
import { until } from "./until";

const HOST = "#deck-shelves-home-overlay";

let open: FakeHome[] = [];
let stops: (() => unknown)[] = [];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(async () => {
  for (const stop of stops) await stop();
  for (const home of open) home.close();
  open = [];
  stops = [];
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

interface Given {
  /** The calls the client's React DOM gives; the test's own when left out. */
  dom?: ClientDom;
  home?: FakeHome;
  routerHook?: unknown;
  scope?: Record<string, unknown>;
  /** The loader's library; one that names the pad's buttons when left out. */
  library?: Record<string, unknown>;
  /** Left out, the loader draws its component before the area is marked ready. */
  undrawn?: boolean;
}

/** The Home with the core's area on it: one row of two cards, each a focus target. */
async function shown(given: Given = {}) {
  const home = given.home ?? fakeHome();
  open.push(home);
  const navigation = fakeNavigation();
  const Target = focusTarget(navigation);
  const loader = fakeLoader();
  const scope: Record<string, unknown> = {
    ...fakeClient({ texts: TEXTS }).scope,
    SteamUIStore: home.store,
    ...given.scope,
  };
  bindDom(given.dom);
  const routerHook = "routerHook" in given ? given.routerHook : loader.loader.routerHook;
  const library = given.library ?? { GamepadButton: BUTTONS };
  const codes = () => library.GamepadButton;
  const made = homePort({ ...readOf(scope), routerHook, library, codes }, quietLog);
  stops.push(() => act(async () => made.stop()));
  const card = (appId: number) =>
    createElement(Target, { key: appId, "data-ds-card": "game", "data-appid": appId });
  const area = () => createElement("div", { "data-shelfid": "first" }, card(10), card(20));
  const handle = made.port.mount(area, vi.fn());
  const tree = given.undrawn ? undefined : await loaderTree(loader.components);
  if (tree) stops.push(tree.leave);
  await act(async () => handle.ready());

  const closed = vi.fn<(reason: OverlayClosed) => void>();
  const over = (content: () => ReactNode, options: Partial<HomeOverlayOptions> = {}) =>
    act(async () => made.port.overlay?.({ content, closed, ...options }));
  /** An overlay that holds one focus target. */
  const field = (options: Partial<HomeOverlayOptions> = {}) =>
    over(() => createElement(Target, { className: "field" }, "search"), options);
  const cards = () => Array.from(home.page.querySelectorAll<HTMLElement>("[data-ds-card]"));
  return {
    ...made,
    home,
    loader,
    navigation,
    Target,
    handle,
    tree,
    closed,
    over,
    field,
    cards,
    host: () => home.page.querySelector<HTMLElement>(HOST),
    inside: () => home.page.querySelector<HTMLElement>(`${HOST} .field`) as HTMLElement,
    active: () => home.page.activeElement,
  };
}

// The observers whose last call, since they are followed, was the one that connects them.
function connected(): unknown[] {
  const on = vi.spyOn(MutationObserver.prototype, "observe").mock;
  const off = vi.spyOn(MutationObserver.prototype, "disconnect").mock;
  const since = new Map(on.contexts.map((observer, n) => [observer, on.invocationCallOrder[n]]));
  off.contexts.forEach((observer, n) => {
    if (off.invocationCallOrder[n] > (since.get(observer) ?? 0)) since.delete(observer);
  });
  return [...since.keys()];
}

// Whether something of the Home heard an event sent to one of its elements.
function heardBy(element: Element, type: string, detail?: Record<string, unknown>) {
  const heard = vi.fn();
  element.addEventListener(type, heard);
  const event = pad(element, type, detail);
  element.removeEventListener(type, heard);
  return { reached: heard.mock.calls.length > 0, event };
}

describe("the overlay over the Home", () => {
  it("is drawn over the page by the loader's component, in an element of its own", async () => {
    const h = await shown();
    const overlay = await h.over(() => "search");
    expect(overlay).toBeDefined();
    expect(h.host()?.parentElement).toBe(h.home.page.body);
    expect(h.host()?.style.display).toBe("contents");
    expect(h.host()?.textContent).toBe("search");
    expect(h.home.root()?.querySelectorAll("[data-ds-card]")).toHaveLength(2);
  });

  it("takes out an element a copy that ended left over the Home", async () => {
    const h = await shown();
    const left = h.home.page.body.appendChild(h.home.page.createElement("div"));
    left.id = "deck-shelves-home-overlay";
    await h.over(() => "search");
    expect(left.isConnected).toBe(false);
    expect(h.home.page.querySelectorAll(HOST)).toHaveLength(1);
  });

  it("lets go of what it drew when it closes", async () => {
    const h = await shown();
    const gone = vi.fn();
    const Drawn = () => {
      useEffect(() => gone, []);
      return "search";
    };
    const overlay = await h.over(() => createElement(Drawn));
    await act(async () => overlay?.close());
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it("goes when the plugin closes it, and a second close does nothing", async () => {
    const h = await shown();
    const overlay = await h.over(() => "search");
    await act(async () => overlay?.close());
    expect(h.host()).toBeNull();
    await act(async () => overlay?.close({ row: "first", appId: 20 }));
    expect(h.closed).not.toHaveBeenCalled();
    expect(h.navigation.taken).toEqual([]);
  });

  it("takes the place of the one before, which hears that it was taken", async () => {
    const h = await shown();
    const back = vi.spyOn(h.focus, "back");
    const first = await h.over(() => "search");
    await h.over(() => "nav");
    expect(h.closed.mock.calls).toEqual([["taken"]]);
    expect(back).not.toHaveBeenCalled();
    expect(h.home.page.querySelectorAll(HOST)).toHaveLength(1);
    expect(h.host()?.textContent).toBe("nav");
    await act(async () => first?.close());
    expect(h.host()?.textContent).toBe("nav");
  });

  it("stays one when the one before opens another as it hears it was taken", async () => {
    const h = await shown();
    const again = (reason: OverlayClosed) => {
      if (reason === "taken") h.port.overlay?.({ content: () => "third", closed: h.closed });
    };
    await h.over(() => "search", { closed: again });
    const second = await h.over(() => "nav");
    expect(h.home.page.querySelectorAll(HOST)).toHaveLength(1);
    expect(h.host()?.textContent).toBe("third");
    expect(h.closed.mock.calls).toEqual([["taken"]]);
    await act(async () => second?.close());
    expect(h.host()?.textContent).toBe("third");
    pad(h.cards()[0], "vgp_oncancel");
    pad(h.cards()[0], "vgp_onbuttonup", { button: BUTTONS.CANCEL });
    await act(async () => {});
    expect(h.host()).toBeNull();
    expect(heardBy(h.cards()[0], "vgp_ondirection").reached).toBe(true);
  });
});

describe("an overlay asked for while the Home is not in front", () => {
  it("does not open on another page of the client", async () => {
    const h = await shown();
    h.home.router.location.pathname = "/library/app/10";
    expect(await h.over(() => "search")).toBeUndefined();
    expect(h.host()).toBeNull();
  });

  it("does not open while a game runs", async () => {
    const home = fakeHome();
    const h = await shown({ home, scope: { SteamUIStore: { ...home.store, RunningApps: [{}] } } });
    expect(await h.over(() => "search")).toBeUndefined();
  });

  it("does not open on the client's desktop interface", async () => {
    const h = await shown();
    h.home.page.body.classList.add("DesktopUI");
    expect(await h.over(() => "search")).toBeUndefined();
  });

  it("does not open before the area is on the Home", async () => {
    const home = fakeHome({ path: "/library/app/10" });
    const h = await shown({ home });
    home.router.location.pathname = "/library/home";
    expect(home.root()).toBeNull();
    expect(await h.over(() => "search")).toBeUndefined();
  });

  it("does not open while the plugin's own root draws the area", async () => {
    const h = await shown({ routerHook: {} });
    expect(h.home.root()?.textContent).toBe("");
    expect(h.home.root()?.querySelectorAll("[data-ds-card]")).toHaveLength(2);
    expect(await h.over(() => "search")).toBeUndefined();
  });
});

describe("where the focus goes when the overlay closes", () => {
  it("is the card the plugin names", async () => {
    const h = await shown();
    const overlay = await h.field();
    await act(async () => overlay?.close({ row: "first", appId: 20 }));
    expect(h.active()).toBe(h.cards()[1]);
  });

  it("is the tile of the client's recents row the plugin names", async () => {
    const home = fakeHome();
    const tile = clientCard(home.page, { width: 134, height: 201, art: 201 });
    tile.querySelector("img")?.setAttribute("src", "/assets/70/library_600x900.jpg");
    tile.tabIndex = 0;
    home.grid.append(tile);
    const h = await shown({ home });
    const overlay = await h.field();
    await act(async () => overlay?.close({ recents: true, appId: 70 }));
    expect(h.active()).toBe(tile);
  });

  it("is the element that had it before, when the plugin names no place", async () => {
    const h = await shown();
    h.focus.ask({ row: "first", appId: 20 });
    const overlay = await h.field();
    await act(async () => h.navigation.node(h.inside()).BTakeFocus());
    expect(h.active()).toBe(h.inside());
    await act(async () => overlay?.close());
    expect(h.active()).toBe(h.cards()[1]);
  });

  it("is left alone by one that was opened to let input through", async () => {
    const h = await shown();
    const back = vi.spyOn(h.focus, "back");
    const overlay = await h.field({ passInput: true });
    await act(async () => overlay?.close());
    expect(back).not.toHaveBeenCalled();
  });

  it("is where it was when the overlay opened, after one that let input through", async () => {
    const h = await shown();
    h.focus.ask({ row: "first", appId: 10 });
    await h.over(() => "showcase", { passInput: true });
    h.focus.ask({ row: "first", appId: 20 });
    const field = await h.field();
    await act(async () => h.navigation.node(h.inside()).BTakeFocus());
    await act(async () => field?.close());
    expect(h.active()).toBe(h.cards()[1]);
  });

  it("is the element the first one found it on, when one took the place of another", async () => {
    const h = await shown();
    const tab = h.home.tabs.appendChild(h.home.page.createElement("button"));
    tab.focus();
    await h.field();
    await act(async () => h.navigation.node(h.inside()).BTakeFocus());
    const second = await h.over(() => "nav");
    await act(async () => second?.close());
    expect(h.active()).toBe(tab);
  });

  it("is not asked of the Home while the overlay holds it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = await shown();
    await h.field();
    h.focus.ask({ row: "first", appId: 10 });
    await act(async () => void (await vi.advanceTimersByTimeAsync(300)));
    expect(h.navigation.taken).toEqual([]);
  });
});

describe("the focus the core asks for while something else has the input", () => {
  const waits = () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it("waits while a side menu of the client's is open, and lands once it closes", async () => {
    waits();
    const home = fakeHome();
    const menus = { m_eOpenSideMenu: 2 };
    Object.assign(home.store.WindowStore.GamepadUIMainWindowInstance, { m_MenuStore: menus });
    const h = await shown({ home });
    h.focus.ask({ row: "first", appId: 20 });
    await wait(300);
    expect(h.navigation.taken).toEqual([]);
    menus.m_eOpenSideMenu = 0;
    await wait(400);
    expect(h.active()).toBe(h.cards()[1]);
  });

  it("waits while a game runs", async () => {
    waits();
    const home = fakeHome();
    const running: unknown[] = [{}];
    const h = await shown({ home, scope: { SteamUIStore: { ...home.store, RunningApps: running } } });
    h.focus.ask({ row: "first", appId: 20 });
    await wait(300);
    expect(h.navigation.taken).toEqual([]);
    running.length = 0;
    await wait(400);
    expect(h.active()).toBe(h.cards()[1]);
  });

  it("is not waited for any more once the core removes its area", async () => {
    waits();
    const h = await shown();
    // On a slow machine the Home may hold a timer of its own by now; the ask adds one.
    const before = vi.getTimerCount();
    h.focus.ask({ row: "first", appId: 20 });
    expect(vi.getTimerCount()).toBe(before + 1);
    await act(async () => h.handle.remove());
    expect(vi.getTimerCount()).toBe(0);
  });

  it("goes back, when restored, to the card the user last moved to", async () => {
    const h = await shown();
    h.cards()[1].focus();
    h.focus.restore();
    expect(h.navigation.taken).toEqual([h.cards()[1]]);
  });
});

describe("the pad while an overlay holds the focus", () => {
  it("closes it with a B its content left unhandled, the focus back where it was", async () => {
    const h = await shown();
    h.focus.ask({ row: "first", appId: 10 });
    await h.field();
    await act(async () => void pad(h.inside(), "vgp_oncancel"));
    expect(h.closed.mock.calls).toEqual([["back"]]);
    expect(h.host()).toBeNull();
    expect(h.active()).toBe(h.cards()[0]);
  });

  it("closes it with the press of B itself, when that is what reaches its edge", async () => {
    const h = await shown();
    await h.field();
    const beyond = vi.fn();
    h.home.page.body.addEventListener("vgp_onbuttondown", beyond);
    await act(async () => void pad(h.inside(), "vgp_onbuttondown", { button: BUTTONS.CANCEL }));
    expect(h.closed.mock.calls).toEqual([["back"]]);
    expect(beyond).not.toHaveBeenCalled();
  });

  it("spends the rest of the B that closed it, wherever that B was aimed", async () => {
    const h = await shown();
    const [card] = h.cards();
    await h.field();
    await act(async () => void pad(h.inside(), "vgp_onbuttondown", { button: BUTTONS.CANCEL }));
    expect(heardBy(card, "vgp_oncancel").reached).toBe(false);
    expect(heardBy(card, "vgp_onbuttonup", { button: BUTTONS.CANCEL }).reached).toBe(false);
    expect(heardBy(card, "vgp_oncancel").reached).toBe(true);

    await h.field();
    await act(async () => void pad(card, "vgp_onbuttondown", { button: BUTTONS.CANCEL }));
    expect(h.closed.mock.calls).toEqual([["back"], ["back"]]);
    expect(heardBy(card, "vgp_oncancel").reached).toBe(false);
  });

  it("closes it with B aimed at the Home under it, and the Home does not hear that B", async () => {
    const h = await shown();
    await h.field();
    const sent = await act(async () => heardBy(h.cards()[0], "vgp_oncancel"));
    expect(sent.reached).toBe(false);
    expect(sent.event.defaultPrevented).toBe(true);
    expect(h.closed.mock.calls).toEqual([["back"]]);
  });

  it.each([
    ["A", "vgp_onbuttondown", { button: BUTTONS.OK }],
    ["the release of A", "vgp_onbuttonup", { button: BUTTONS.OK }],
    ["what the client makes of A", "vgp_onok", {}],
    ["a direction", "vgp_ondirection", { button: BUTTONS.DIR_DOWN }],
    ["the menu button", "vgp_onmenubutton", {}],
  ])("keeps %s aimed at the Home under it from the Home", async (_, type, detail) => {
    const h = await shown();
    await h.field();
    const sent = heardBy(h.cards()[0], type, detail);
    expect(sent.reached).toBe(false);
    expect(h.host()).not.toBeNull();
    expect(h.closed).not.toHaveBeenCalled();
  });

  it.each(Object.entries(BUTTONS))("keeps the press of %s from the Home under it", async (_, button) => {
    const h = await shown();
    await h.field();
    const sent = await act(async () => heardBy(h.cards()[0], "vgp_onbuttondown", { button }));
    expect(sent.reached).toBe(false);
  });

  it("stops the event the client wraps in a press it keeps from the Home", async () => {
    const h = await shown();
    await h.field();
    const inner = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    pad(h.cards()[0], "vgp_onbuttondown", { button: BUTTONS.OK, event: inner });
    expect(inner.preventDefault).toHaveBeenCalledTimes(1);
    expect(inner.stopPropagation).toHaveBeenCalledTimes(1);
  });

  it("never keeps a button of the client's own menus from the client", async () => {
    const h = await shown();
    await h.field();
    const down = heardBy(h.cards()[0], "vgp_onbuttondown", { button: CLIENT_MENU_BUTTON });
    const up = heardBy(h.cards()[0], "vgp_onbuttonup", { button: CLIENT_MENU_BUTTON });
    expect([down.reached, up.reached]).toEqual([true, true]);
    expect(down.event.defaultPrevented).toBe(false);
    expect(h.host()).not.toBeNull();
  });

  it("takes no press for B where the loader's library names no buttons", async () => {
    const h = await shown({ library: {} });
    await h.field();
    pad(h.inside(), "vgp_onbuttondown");
    expect(h.closed).not.toHaveBeenCalled();
    expect(heardBy(h.cards()[0], "vgp_onbuttondown", { button: BUTTONS.OK }).reached).toBe(true);
    await act(async () => void pad(h.inside(), "vgp_oncancel"));
    expect(h.closed.mock.calls).toEqual([["back"]]);
  });

  it("leaves alone a press sent to no element of the Home", async () => {
    const h = await shown();
    await h.field();
    const sent = heardBy(h.home.page.body, "vgp_onbuttondown", { button: BUTTONS.OK });
    expect(sent.reached).toBe(true);
    expect(sent.event.defaultPrevented).toBe(false);
  });

  it("leaves every press to what the overlay holds", async () => {
    const h = await shown();
    await h.field();
    const sent = heardBy(h.inside(), "vgp_onbuttondown", { button: BUTTONS.OK });
    expect(sent.reached).toBe(true);
    expect(sent.event.defaultPrevented).toBe(false);
    expect(h.closed).not.toHaveBeenCalled();
  });

  it("lets no direction out of the overlay", async () => {
    const h = await shown();
    await h.field();
    const beyond = vi.fn();
    h.home.page.body.addEventListener("vgp_ondirection", beyond);
    pad(h.inside(), "vgp_ondirection", { button: BUTTONS.DIR_LEFT });
    expect(beyond).not.toHaveBeenCalled();
    expect(h.host()).not.toBeNull();
  });

  it("puts the focus back in the overlay when it lands on the Home under it", async () => {
    const h = await shown();
    await h.field();
    await act(async () => h.navigation.node(h.inside()).BTakeFocus());
    h.navigation.taken.length = 0;
    h.cards()[0].focus();
    expect(h.active()).toBe(h.inside());
    expect(h.navigation.taken).toEqual([h.inside()]);
  });

  it("keeps the page where it was when the focus inside it makes the page scroll", async () => {
    const h = await shown();
    const page = h.home.page.documentElement;
    page.scrollTop = 40;
    await h.field();
    const node = h.navigation.node(h.inside());
    const taking = node.BTakeFocus;
    // The navigation scrolls to what it focuses: at once, and again a frame later.
    node.BTakeFocus = () => {
      page.scrollTop = 300;
      h.home.view.requestAnimationFrame(() => {
        page.scrollLeft = 12;
      });
      return taking();
    };
    await act(async () => node.BTakeFocus());
    expect(page.scrollTop).toBe(40);
    await h.home.frame();
    expect([page.scrollTop, page.scrollLeft]).toEqual([40, 0]);
  });

  it("leaves the page alone once it is closed, however often the focus moved in it", async () => {
    const h = await shown();
    const page = h.home.page.documentElement;
    const overlay = await h.field();
    const node = h.navigation.node(h.inside());
    await act(async () => {
      node.BTakeFocus();
      h.inside().blur();
      node.BTakeFocus();
    });
    await act(async () => overlay?.close());
    page.scrollTop = 300;
    await h.home.frame();
    expect(page.scrollTop).toBe(300);
  });

  it("leaves a focus that lands outside the Home, and one before the overlay had any", async () => {
    const h = await shown();
    await h.field();
    h.cards()[0].focus();
    expect(h.active()).toBe(h.cards()[0]);
    await act(async () => h.navigation.node(h.inside()).BTakeFocus());
    const elsewhere = h.home.page.body.appendChild(h.home.page.createElement("button"));
    elsewhere.focus();
    expect(h.active()).toBe(elsewhere);
  });
});

describe("an overlay opened to close on any input", () => {
  it.each([
    ["a button of the pad", "vgp_onbuttondown", { button: BUTTONS.SECONDARY }],
    ["a direction", "vgp_ondirection", { button: BUTTONS.DIR_UP }],
    ["a key", "keydown", {}],
    ["the pointer", "pointerdown", {}],
    ["the wheel", "wheel", {}],
  ])("closes on %s, which goes no further", async (_, type, detail) => {
    const h = await shown();
    await h.over(() => "slides", { dismissOnInput: true });
    const sent = await act(async () => heardBy(h.cards()[0], type, detail));
    expect(h.closed.mock.calls).toEqual([["input"]]);
    expect(h.host()).toBeNull();
    expect(sent.reached).toBe(false);
    expect(sent.event.defaultPrevented).toBe(true);
  });

  it("closes on a button of the client's own menus too, and lets that one through", async () => {
    const h = await shown();
    await h.over(() => "slides", { dismissOnInput: true });
    const sent = await act(async () =>
      heardBy(h.cards()[0], "vgp_onbuttondown", { button: CLIENT_MENU_BUTTON }),
    );
    expect(h.closed.mock.calls).toEqual([["input"]]);
    expect(sent.reached).toBe(true);
  });

  it("does not close on the release of a button pressed before it opened", async () => {
    const h = await shown();
    await h.over(() => "slides", { dismissOnInput: true });
    pad(h.cards()[0], "vgp_onbuttonup", { button: BUTTONS.OK });
    expect(h.closed).not.toHaveBeenCalled();
  });

  it("spends the rest of the press that closed it, up to the release", async () => {
    const h = await shown();
    await h.over(() => "slides", { dismissOnInput: true });
    const [card] = h.cards();
    await act(async () => void pad(card, "vgp_onbuttondown", { button: BUTTONS.OK }));
    const made = heardBy(card, "vgp_onok");
    const repeat = heardBy(card, "vgp_onbuttondown", { button: BUTTONS.OK, is_repeat: true });
    const release = heardBy(card, "vgp_onbuttonup", { button: BUTTONS.OK });
    expect([made.reached, repeat.reached, release.reached]).toEqual([false, false, false]);
    expect(heardBy(card, "vgp_onok").reached).toBe(true);
  });

  it("leaves alone the press that starts after the one that closed it", async () => {
    const h = await shown();
    await h.over(() => "slides", { dismissOnInput: true });
    const [card] = h.cards();
    await act(async () => void pad(card, "vgp_ondirection", { button: BUTTONS.DIR_DOWN }));
    expect(heardBy(card, "vgp_onbuttondown", { button: BUTTONS.OK }).reached).toBe(true);
    expect(heardBy(card, "vgp_onok").reached).toBe(true);
  });

  it("keeps the focus on the card that had it", async () => {
    const h = await shown();
    h.focus.ask({ row: "first", appId: 20 });
    await h.over(() => "slides", { dismissOnInput: true });
    await act(async () => void pad(h.cards()[1], "keydown"));
    expect(h.active()).toBe(h.cards()[1]);
  });
});

describe("an overlay opened to let input through", () => {
  it("takes nothing from the Home and does not close by itself", async () => {
    const h = await shown();
    await h.over(() => "showcase", { passInput: true });
    const [card] = h.cards();
    const press = heardBy(card, "vgp_onbuttondown", { button: BUTTONS.OK });
    const back = heardBy(card, "vgp_oncancel");
    expect([press.reached, back.reached]).toEqual([true, true]);
    card.focus();
    expect(h.active()).toBe(card);
    expect(h.closed).not.toHaveBeenCalled();
    expect(h.host()).not.toBeNull();
  });

  it("does not hold the Home's focus back", async () => {
    const h = await shown();
    await h.over(() => "showcase", { passInput: true });
    h.focus.ask({ row: "first", appId: 20 });
    expect(h.active()).toBe(h.cards()[1]);
  });
});

describe("an overlay that any input closes, over a page that is not the Home", () => {
  const away = (h: Awaited<ReturnType<typeof shown>>) => {
    h.home.go("/library/app/10");
    return h.home.frame();
  };

  it("opens over another page of the client, drawn by the loader's component", async () => {
    const h = await shown();
    await away(h);
    expect(await h.over(() => "slides", { dismissOnInput: true })).toBeDefined();
    expect(h.host()?.parentElement).toBe(h.home.page.body);
    expect(h.host()?.textContent).toBe("slides");
  });

  it("is drawn once the client took the Home out of the page", async () => {
    const h = await shown();
    const area = h.home.root();
    h.home.leave();
    await away(h);
    await until(() => expect(area?.querySelector("[data-ds-card]")).toBeNull());
    await h.over(() => "slides", { dismissOnInput: true });
    expect(h.host()?.textContent).toBe("slides");
    expect(h.closed).not.toHaveBeenCalled();
  });

  it("is drawn once though the loader draws its component in two places", async () => {
    const h = await shown();
    const again = await loaderTree(h.loader.components);
    stops.push(again.leave);
    await away(h);
    await h.over(() => "slides", { dismissOnInput: true });
    expect(h.host()?.textContent).toBe("slides");
  });

  it("stays drawn when the client takes the Home out of the page under it", async () => {
    const h = await shown();
    await h.over(() => "slides", { dismissOnInput: true });
    const area = h.home.root();
    h.home.leave();
    await away(h);
    await until(() => expect(area?.querySelector("[data-ds-card]")).toBeNull());
    expect(h.closed).not.toHaveBeenCalled();
    expect(h.host()?.textContent).toBe("slides");
  });

  it("closes on any input there, which goes no further", async () => {
    const h = await shown();
    await away(h);
    await h.over(() => "slides", { dismissOnInput: true });
    const sent = await act(async () => heardBy(h.home.page.body, "keydown"));
    expect(h.closed.mock.calls).toEqual([["input"]]);
    expect(sent.event.defaultPrevented).toBe(true);
  });

  it("stays while the client moves from page to page, and closes when the core removes its area", async () => {
    const h = await shown();
    await h.over(() => "slides", { dismissOnInput: true });
    await away(h);
    h.home.go("/library/home");
    await h.home.frame();
    expect(h.closed).not.toHaveBeenCalled();
    await act(async () => h.handle.remove());
    expect(h.closed.mock.calls).toEqual([["left"]]);
    expect(h.host()).toBeNull();
  });

  it("does not open while a game runs", async () => {
    const home = fakeHome({ path: "/library/app/10" });
    const h = await shown({ home, scope: { SteamUIStore: { ...home.store, RunningApps: [{}] } } });
    expect(await h.over(() => "slides", { dismissOnInput: true })).toBeUndefined();
  });

  it("does not open where the loader draws no component of the plugin's", async () => {
    const h = await shown({ routerHook: {} });
    await away(h);
    expect(await h.over(() => "slides", { dismissOnInput: true })).toBeUndefined();
  });

  it("does not open on the client's desktop interface", async () => {
    const h = await shown();
    h.home.page.body.classList.add("DesktopUI");
    expect(await h.over(() => "slides", { dismissOnInput: true })).toBeUndefined();
  });

  it("is not opened off the Home for one that lets input through", async () => {
    const h = await shown();
    await away(h);
    const options = { dismissOnInput: true, passInput: true };
    expect(await h.over(() => "slides", options)).toBeUndefined();
  });
});

describe("an overlay the Home leaves under", () => {
  it("closes when the client takes its Home out of the page, the focus left alone", async () => {
    const h = await shown();
    await h.field();
    const back = vi.spyOn(h.focus, "back");
    h.home.leave();
    await h.home.frame();
    expect(h.closed.mock.calls).toEqual([["left"]]);
    expect(h.host()).toBeNull();
    expect(back).not.toHaveBeenCalled();
  });

  it("closes when the client moves to another page with the Home still drawn", async () => {
    const h = await shown();
    await h.field();
    h.home.go("/library/app/10");
    await h.home.frame();
    expect(h.closed.mock.calls).toEqual([["left"]]);
    expect(h.home.root()).not.toBeNull();
  });

  it("closes when the core removes its area", async () => {
    const h = await shown();
    await h.field();
    await act(async () => h.handle.remove());
    expect(h.closed.mock.calls).toEqual([["left"]]);
    expect(h.host()).toBeNull();
  });

  it.each([
    ["takes its Home out of the page", (home: FakeHome) => home.leave()],
    ["moves to another page", (home: FakeHome) => home.go("/library/app/10")],
  ])("lets the core remove its area as it hears of the close, when the client %s", async (_, away) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const h = await shown();
    await h.field({ closed: () => h.handle.remove() });
    connected();
    away(h.home);
    await act(async () => h.home.frame());
    expect(h.host()).toBeNull();
    expect(h.home.page.querySelector("#deck-shelves-home-root")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(connected()).toEqual([]);
    h.home.go("/library/home");
    h.home.build();
    await act(async () => h.home.frame());
    expect(h.home.page.querySelector("#deck-shelves-home-root")).toBeNull();
  });
});

describe("an overlay that cannot be drawn", () => {
  it("closes as failed when its content throws, and the area stays", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const h = await shown();
    await h.over(() => {
      throw new Error("no search today");
    });
    expect(h.closed.mock.calls).toEqual([["failed"]]);
    expect(h.host()).toBeNull();
    expect(h.cards()).toHaveLength(2);
  });

  it("closes as failed when the client will not carry its content over the page", async () => {
    // A client that carries the area and refuses what goes over it.
    const carry = (tree: ReactNode, into: Element) => {
      if (into.id === "deck-shelves-home-overlay") throw new Error("not there");
      return createPortal(tree, into);
    };
    const h = await shown({ dom: { createRoot, createPortal: carry } });
    await h.over(() => "search");
    expect(h.closed.mock.calls).toEqual([["failed"]]);
    expect(h.host()).toBeNull();
    expect(h.cards()).toHaveLength(2);
  });

  it("leaves the focus alone when one opened to let input through fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const h = await shown();
    const back = vi.spyOn(h.focus, "back");
    await h.over(
      () => {
        throw new Error("no showcase today");
      },
      { passInput: true },
    );
    expect(h.closed.mock.calls).toEqual([["failed"]]);
    expect(back).not.toHaveBeenCalled();
  });

  it("closes as failed when the loader stops drawing its component", async () => {
    const h = await shown();
    await h.field();
    await h.tree?.leave();
    expect(h.closed.mock.calls).toEqual([["failed"]]);
    expect(h.host()).toBeNull();
  });

  it("does not throw into the client when what hears its close does", async () => {
    const h = await shown();
    h.closed.mockImplementation(() => {
      throw new Error("not listening");
    });
    await h.field();
    expect(() => pad(h.cards()[0], "vgp_oncancel")).not.toThrow();
    expect(h.host()).toBeNull();
  });
});

describe("what an overlay leaves behind", () => {
  it("is nothing once it closes: no element, no listener on the Home's window", async () => {
    const home = fakeHome();
    const h = await shown({ home });
    const added = vi.spyOn(home.view, "addEventListener");
    const removed = vi.spyOn(home.view, "removeEventListener");
    const overlay = await h.field();
    expect(added.mock.calls.length).toBeGreaterThan(0);
    await act(async () => overlay?.close());
    await act(async () => h.focus.stop());
    expect(removed).toHaveBeenCalledTimes(added.mock.calls.length);
    expect(home.page.querySelector(HOST)).toBeNull();
  });

  it("is nothing once the bindings stop, an open one and a spent press included", async () => {
    const home = fakeHome();
    const added = vi.spyOn(home.view, "addEventListener");
    const removed = vi.spyOn(home.view, "removeEventListener");
    const h = await shown({ home });
    await h.over(() => "slides", { dismissOnInput: true });
    await act(async () => void pad(h.cards()[0], "vgp_onbuttondown", { button: BUTTONS.OK }));
    await h.field();
    expect(heardBy(h.inside(), "vgp_onok").reached).toBe(false);
    await act(async () => h.stop());
    expect(removed).toHaveBeenCalledTimes(added.mock.calls.length);
    expect(home.page.querySelector(HOST)).toBeNull();
    expect(h.closed.mock.calls).toEqual([["input"]]);
  });
});

describe("the block at the top of the Home", () => {
  it("is reached up from the area's first row and left down to it", async () => {
    const h = await shown();
    const top = h.port.mountTop?.(
      () => createElement(h.Target, { className: "sh-focusable" }, "open"),
      vi.fn(),
    );
    await h.tree?.draw();
    await act(async () => top?.ready());
    const block = h.home.page.getElementById("deck-shelves-home-top") as HTMLElement;
    sized(block, { width: 800, height: 120 });
    const stop = block.querySelector(".sh-focusable") as HTMLElement;
    const up = pad(h.cards()[0], "vgp_ondirection", { button: BUTTONS.DIR_UP });
    expect(up.defaultPrevented).toBe(true);
    expect(h.active()).toBe(stop);
    pad(stop, "vgp_ondirection", { button: BUTTONS.DIR_DOWN });
    expect(h.active()).toBe(h.cards()[0]);
    await act(async () => top?.remove());
    pad(h.cards()[0], "vgp_ondirection", { button: BUTTONS.DIR_UP });
    expect(h.active()).toBe(h.cards()[0]);
  });
});
