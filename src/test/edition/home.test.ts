// @vitest-environment jsdom
import { act, createElement, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { homePort } from "../../ports/home";
import { bindDom, type ClientDom } from "./client-dom";
import { fakeClient } from "./fake-client";
import { clientCard, type FakeHome, fakeHome, loaderTree, readOf, sized, TEXTS } from "./fake-home";
import { fakeGuard } from "./fake-guard";
import { fakeLoader, quietLog } from "./fake-loader";
import { fakeWaits } from "./own-timers";

const ROOT_ID = "deck-shelves-home-root";
const content = () => createElement("div", { className: "deck-shelves-root" }, "shelves");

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

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

interface Given {
  /** The calls the client's React DOM gives; the test's own when left out. */
  dom?: ClientDom;
  home?: FakeHome;
  /** The loader's router hook; the stand-in's, which takes a component, when left out. */
  routerHook?: unknown;
  /** What the client's global object holds besides its stores. */
  scope?: Record<string, unknown>;
  /** Hears the start's steps. */
  step?: (name: string) => void;
  /** Whether the edition may keep working; none when left out. */
  guard?: ReturnType<typeof fakeGuard>["guard"];
}

function bound(given: Given = {}) {
  const home = given.home ?? fakeHome();
  open.push(home);
  const loader = fakeLoader();
  const scope: Record<string, unknown> = {
    ...fakeClient({ texts: TEXTS }).scope,
    SteamUIStore: home.store,
    ...given.scope,
  };
  bindDom(given.dom);
  const routerHook = "routerHook" in given ? given.routerHook : loader.loader.routerHook;
  const made = homePort(
    {
      ...readOf(scope),
      routerHook,
      library: {},
      codes: () => undefined,
      step: given.step,
      guard: given.guard,
    },
    quietLog,
  );
  stops.push(() => act(async () => made.stop()));
  return { ...made, home, loader, scope };
}

/** An area the core mounted and marked ready, with the loader drawing its component. */
async function shown(given: Given = {}) {
  const b = bound(given);
  const failed = vi.fn();
  const handle = b.port.mount(content, failed);
  const tree = await loaderTree(b.loader.components);
  stops.push(tree.leave);
  await act(async () => handle.ready());
  return { ...b, handle, failed, tree };
}

const drawnIn = (home: FakeHome) => home.root()?.textContent ?? "";

describe("the area on the client's Home", () => {
  it("is put after the recents row only once the core marks it ready", async () => {
    const b = bound();
    const handle = b.port.mount(content, vi.fn());
    const tree = await loaderTree(b.loader.components);
    stops.push(tree.leave);
    expect(b.home.root()).toBeNull();
    await act(async () => handle.ready());
    const root = b.home.root();
    expect(root?.previousElementSibling).toBe(b.home.recents);
    expect(root?.nextElementSibling).toBe(b.home.tabs);
    expect(drawnIn(b.home)).toBe("shelves");
  });

  it("leaves nothing behind once it is removed", async () => {
    fakeWaits();
    const home = fakeHome();
    const added = vi.spyOn(home.view, "addEventListener");
    const taken = vi.spyOn(home.view, "removeEventListener");
    const frames = vi.spyOn(home.view, "requestAnimationFrame");
    const b = await shown({ home });
    home.leave();
    await home.frame();
    await act(async () => b.handle.remove());
    expect(home.root()).toBeNull();
    expect(b.loader.components.size).toBe(0);
    expect(home.listening()).toBe(0);
    expect(taken).toHaveBeenCalledTimes(added.mock.calls.length);
    // A read of the client's mark under way ends by itself, and no timer outlives it.
    await wait(0);
    expect(vi.getTimerCount()).toBe(0);
    // Nothing follows the page any more: the only frames asked for are this test's own two.
    frames.mockClear();
    home.build();
    home.go("/library/home");
    home.view.dispatchEvent(new Event("resize"));
    await home.frame();
    expect(frames).toHaveBeenCalledTimes(2);
    expect(home.page.getElementById(ROOT_ID)).toBeNull();
  });

  it("does not come back after a second removal or a late ready", async () => {
    const b = await shown();
    await act(async () => b.handle.remove());
    await act(async () => {
      b.handle.remove();
      b.handle.ready();
    });
    expect(b.home.root()).toBeNull();
  });

  it("goes back after the row when the client puts something between them", async () => {
    const b = await shown();
    const root = b.home.root() as HTMLElement;
    b.home.box.insertBefore(b.home.page.createElement("section"), root);
    await b.home.frame();
    expect(root.previousElementSibling).toBe(b.home.recents);
  });

  it("is not moved while it sits in its place", async () => {
    const b = await shown();
    const moved = vi.spyOn(b.home.box, "insertBefore");
    b.home.box.append(b.home.page.createElement("section"));
    await b.home.frame();
    expect(moved).not.toHaveBeenCalled();
  });

  it("takes out a root of the same id that it did not make", async () => {
    const home = fakeHome();
    const left = home.page.createElement("div");
    left.id = ROOT_ID;
    home.box.append(left);
    await shown({ home });
    expect(left.isConnected).toBe(false);
    expect(home.page.querySelectorAll(`#${ROOT_ID}`)).toHaveLength(1);
  });

  it("is not put on the client's desktop interface", async () => {
    const home = fakeHome();
    home.page.body.classList.add("DesktopUI");
    await shown({ home });
    expect(home.root()).toBeNull();
  });

  it("stays on the Home while the page opened from it shows tabs of its own", async () => {
    const b = await shown();
    b.port.hideNative?.("tabs");
    const { page } = b.home;
    const list = page.createElement("div");
    list.setAttribute("role", "tablist");
    list.textContent = `${TEXTS["#HomeTab_Friends"]} e chat`;
    const column = page.createElement("div");
    column.append(list);
    const other = page.createElement("div");
    other.append(column, page.createElement("div"));
    b.home.go("/settings/general");
    b.home.box.style.display = "none";
    page.body.prepend(other);
    await b.home.frame();
    expect(other.querySelector(`#${ROOT_ID}`)).toBeNull();
    expect(column.hasAttribute("data-ds-hidden")).toBe(false);
    other.remove();
    b.home.box.style.display = "";
    b.home.go("/library/home");
    await b.home.frame();
    expect(b.home.root()?.previousElementSibling).toBe(b.home.recents);
    expect(b.home.tabs.getAttribute("data-ds-hidden")).toBe("tabs");
  });
});

describe("the Home the client builds again", () => {
  it("gets the same root back after its new recents row, and the core is told", async () => {
    const b = await shown();
    const told = vi.fn();
    const stop = b.port.subscribeRebuilt?.(told);
    const root = b.home.root();
    b.home.leave();
    await b.home.frame();
    expect(root?.isConnected).toBe(false);
    b.home.build();
    await b.home.frame();
    expect(b.home.root()).toBe(root);
    expect(root?.previousElementSibling).toBe(b.home.recents);
    expect(drawnIn(b.home)).toBe("shelves");
    expect(told).toHaveBeenCalledTimes(1);
    stop?.();
    b.home.leave();
    await b.home.frame();
    b.home.build();
    await b.home.frame();
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("is told too when the client puts back the Home it had, the area in it", async () => {
    const b = await shown();
    const told = vi.fn();
    b.port.subscribeRebuilt?.(told);
    const back = b.home.leave();
    await b.home.frame();
    back();
    await b.home.frame();
    expect(told).toHaveBeenCalledTimes(1);
    expect(drawnIn(b.home)).toBe("shelves");
  });

  it("is not told of the first time the area is put", async () => {
    const b = bound({ routerHook: {} });
    const told = vi.fn();
    b.port.subscribeRebuilt?.(told);
    const handle = b.port.mount(content, vi.fn());
    await act(async () => handle.ready());
    b.home.leave()();
    await b.home.frame();
    expect(b.home.root()).not.toBeNull();
    expect(told).not.toHaveBeenCalled();
  });

  it("keeps the area's cards for a moment after the Home goes, then lets them go", async () => {
    fakeWaits();
    const b = await shown();
    const root = b.home.root() as HTMLElement;
    b.home.leave();
    await b.home.frame();
    await wait(599);
    expect(root.textContent).toBe("shelves");
    await wait(1);
    expect(root.textContent).toBe("");
    b.home.build();
    await b.home.frame();
    expect(drawnIn(b.home)).toBe("shelves");
  });

  it("keeps the cards when the Home is back within that moment", async () => {
    fakeWaits();
    const b = await shown();
    const card = b.home.root()?.firstElementChild;
    b.home.leave();
    await b.home.frame();
    await wait(300);
    b.home.build();
    await b.home.frame();
    await wait(600);
    expect(b.home.root()?.firstElementChild).toBe(card);
  });
});

describe("the area off the Home", () => {
  // The rows the core draws, counted each time React mounts them.
  function counted() {
    const mounts = { count: 0 };
    function Rows() {
      useEffect(() => {
        mounts.count += 1;
      }, []);
      return createElement("div", { className: "deck-shelves-root" }, "shelves");
    }
    return { mounts, content: () => createElement(Rows) };
  }

  async function drawnRows(guard: ReturnType<typeof fakeGuard>["guard"]) {
    const rows = counted();
    const b = bound({ guard });
    const handle = b.port.mount(rows.content, vi.fn());
    const tree = await loaderTree(b.loader.components);
    stops.push(tree.leave);
    await act(async () => handle.ready());
    return { ...b, mounts: rows.mounts };
  }

  it("stays drawn while no game is open, and comes back to a new Home as it was", async () => {
    fakeWaits();
    const b = await drawnRows(fakeGuard().guard);
    const rows = b.home.root()?.firstElementChild;
    b.home.go("/library");
    b.home.leave();
    await b.home.frame();
    await wait(10_000);
    expect(rows?.textContent).toBe("shelves");
    b.home.build();
    b.home.go("/library/home");
    await b.home.frame();
    expect(b.home.root()?.previousElementSibling).toBe(b.home.recents);
    expect(b.home.root()?.firstElementChild).toBe(rows);
    expect(b.mounts.count).toBe(1);
  });

  it("is let go when a game starts while the Home is away", async () => {
    fakeWaits();
    const games = fakeGuard();
    const b = await drawnRows(games.guard);
    const root = b.home.root() as HTMLElement;
    b.home.leave();
    await b.home.frame();
    await wait(1_000);
    expect(root.textContent).toBe("shelves");
    await act(async () => games.run(true));
    expect(root.textContent).toBe("");
    games.run(false);
    b.home.build();
    await b.home.frame();
    expect(drawnIn(b.home)).toBe("shelves");
    expect(b.mounts.count).toBe(2);
  });

  it("is let go at once when the system sleeps while the Home is away", async () => {
    fakeWaits();
    const power = fakeGuard();
    const b = await drawnRows(power.guard);
    const root = b.home.root() as HTMLElement;
    b.home.leave();
    await b.home.frame();
    await wait(1_000);
    expect(root.textContent).toBe("shelves");
    await act(async () => power.sleep(true));
    expect(root.textContent).toBe("");
    power.sleep(false);
    b.home.build();
    await b.home.frame();
    expect(drawnIn(b.home)).toBe("shelves");
    expect(b.mounts.count).toBe(2);
  });

  it("is let go when a game starts within the moment the Home is away", async () => {
    fakeWaits();
    const games = fakeGuard();
    const b = await drawnRows(games.guard);
    const root = b.home.root() as HTMLElement;
    b.home.leave();
    await b.home.frame();
    await wait(300);
    expect(root.textContent).toBe("shelves");
    await act(async () => games.run(true));
    expect(root.textContent).toBe("");
    await wait(300);
    expect(root.textContent).toBe("");
  });

  it("is let go after a moment when the Home goes with a game open", async () => {
    fakeWaits();
    const games = fakeGuard();
    const b = await drawnRows(games.guard);
    const root = b.home.root() as HTMLElement;
    games.run(true);
    b.home.leave();
    await b.home.frame();
    await wait(599);
    expect(root.textContent).toBe("shelves");
    await wait(1);
    expect(root.textContent).toBe("");
  });

  it("stays drawn when a game starts with the area on the Home", async () => {
    fakeWaits();
    const games = fakeGuard();
    const b = await drawnRows(games.guard);
    await act(async () => games.run(true));
    expect(drawnIn(b.home)).toBe("shelves");
    expect(b.mounts.count).toBe(1);
  });
});

describe("the signs that the Home is there", () => {
  it("tell the start's log once a mount when the Home shows no place, then when the area is placed", async () => {
    const home = fakeHome();
    const steps: string[] = [];
    const back = home.leave();
    await shown({ home, step: (name) => steps.push(name) });
    home.go("/library/home");
    await home.frame();
    expect(steps).toEqual(["the Home shows no place for the area yet"]);
    back();
    await home.frame();
    home.build();
    await home.frame();
    expect(home.root()).not.toBeNull();
    expect(steps).toEqual(["the Home shows no place for the area yet", "the Home's area was placed"]);
  });

  it("are not looked for in the page while the client's router is elsewhere", async () => {
    const home = fakeHome({ path: "/library/app/1001" });
    const looked = vi.spyOn(home.page, "querySelectorAll");
    await shown({ home });
    home.box.append(home.page.createElement("div"));
    await home.frame();
    expect(home.root()).toBeNull();
    expect(looked).not.toHaveBeenCalled();
    home.go("/library/home");
    await home.frame();
    expect(home.root()?.previousElementSibling).toBe(home.recents);
  });

  it("are looked for at every change of the page while the router tells nothing", async () => {
    const home = fakeHome();
    Reflect.deleteProperty(home.store.WindowStore.GamepadUIMainWindowInstance, "m_history");
    const back = home.leave();
    await shown({ home });
    expect(home.root()).toBeNull();
    back();
    await home.frame();
    expect(home.root()).not.toBeNull();
  });

  it("are looked for a few times when the client has no window yet", async () => {
    fakeWaits();
    const home = fakeHome();
    const b = bound({ home, routerHook: {}, scope: { SteamUIStore: undefined } });
    const handle = b.port.mount(content, vi.fn());
    handle.ready();
    expect(vi.getTimerCount()).toBe(1);
    await wait(500 + 1000);
    expect(home.root()).toBeNull();
    b.scope.SteamUIStore = home.store;
    await wait(2000);
    expect(home.root()).not.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("are given up after about a minute without a window", async () => {
    fakeWaits();
    const b = bound({ scope: { SteamUIStore: undefined } });
    b.port.mount(content, vi.fn()).ready();
    await wait(63_000);
    expect(vi.getTimerCount()).toBe(1);
    await wait(500);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("are looked for again when the window loads its page anew", async () => {
    fakeWaits();
    const b = await shown();
    const root = b.home.root() as HTMLElement;
    b.home.view.dispatchEvent(new Event("pagehide"));
    root.remove();
    expect(b.home.listening()).toBe(0);
    await wait(500);
    expect(b.home.root()).toBe(root);
    expect(b.home.listening()).toBe(1);
  });
});

describe("the client's blocks the core hides", () => {
  it("go out of the layout and come back as they were", async () => {
    const b = await shown();
    b.home.recents.style.display = "flex";
    const showRecents = b.port.hideNative?.("recents");
    const showTabs = b.port.hideNative?.("tabs");
    expect(b.home.recents.style.display).toBe("none");
    expect(b.home.recents.style.getPropertyPriority("display")).toBe("important");
    expect(b.home.recents.getAttribute("data-ds-hidden")).toBe("recents");
    expect(b.home.tabs.style.display).toBe("none");
    expect(b.home.tabs.getAttribute("data-ds-hidden")).toBe("tabs");
    showRecents?.();
    expect(b.home.recents.style.display).toBe("flex");
    expect(b.home.recents.hasAttribute("data-ds-hidden")).toBe(false);
    expect(b.home.tabs.style.display).toBe("none");
    showTabs?.();
    expect(b.home.tabs.style.display).toBe("");
  });

  it("leave the room of the client's header above the area while the row is hidden", async () => {
    const b = await shown();
    const root = b.home.root() as HTMLElement;
    const show = b.port.hideNative?.("recents");
    expect(root.style.marginTop).toBe("56px");
    show?.();
    expect(root.style.marginTop).toBe("");
  });

  it("give the focus to the recents row shown again, and once the input is back", async () => {
    for (const input of [true, false]) {
      const b = await shown();
      vi.spyOn(b.home.page, "hasFocus").mockReturnValue(input);
      const first = b.home.grid.appendChild(clientCard(b.home.page, CARD_BOX));
      first.tabIndex = 0;
      const seen = vi.fn();
      first.scrollIntoView = seen;
      const card = b.home.root()?.appendChild(b.home.page.createElement("button"));
      const show = b.port.hideNative?.("recents");
      card?.focus();
      show?.();
      expect(b.home.page.activeElement).toBe(first);
      expect(seen).toHaveBeenCalledTimes(1);
      card?.focus();
      b.home.view.dispatchEvent(new FocusEvent("focus"));
      expect(b.home.page.activeElement).toBe(input ? card : first);
    }
  });

  it("are hidden as soon as the area is put, when the core asked before", async () => {
    const b = bound({ routerHook: {} });
    b.port.hideNative?.("tabs");
    expect(b.home.tabs.style.display).toBe("");
    const handle = b.port.mount(content, vi.fn());
    await act(async () => handle.ready());
    expect(b.home.tabs.style.display).toBe("none");
  });

  it("stay hidden when the client makes the block anew or writes its style again", async () => {
    const b = await shown();
    b.port.hideNative?.("recents");
    const root = b.home.root() as HTMLElement;
    const anew = b.home.page.createElement("div");
    anew.append(b.home.grid);
    b.home.recents.replaceWith(anew);
    await b.home.frame();
    expect(anew.style.display).toBe("none");
    expect(root.previousElementSibling).toBe(anew);
    anew.setAttribute("style", "opacity: 1");
    await b.home.frame();
    expect(anew.style.display).toBe("none");
  });

  it("are hidden again on the Home the client builds anew", async () => {
    const b = await shown();
    b.port.hideNative?.("recents");
    const gone = b.home.recents;
    b.home.leave();
    await b.home.frame();
    expect(gone.style.display).toBe("");
    b.home.build();
    await b.home.frame();
    expect(b.home.recents.style.display).toBe("none");
    expect(b.home.tabs.style.display).toBe("");
  });

  it("come back when the area is removed", async () => {
    const b = await shown();
    b.port.hideNative?.("recents");
    b.port.hideNative?.("tabs");
    await act(async () => b.handle.remove());
    expect(b.home.recents.style.display).toBe("");
    expect(b.home.tabs.style.display).toBe("");
    expect(b.home.page.querySelector("[data-ds-hidden]")).toBeNull();
  });

  it("are the block before the area in the client's large-art layout", async () => {
    const home = fakeHome({ label: "grid" });
    home.grid.removeAttribute("role");
    const b = await shown({ home });
    expect(b.home.root()?.previousElementSibling).toBe(home.recents);
    const show = b.port.hideNative?.("recents");
    expect(home.recents.style.display).toBe("");
    show?.();
    home.box.classList.add("BigArtMode");
    b.port.hideNative?.("recents");
    expect(home.recents.style.display).toBe("none");
  });

  it("are never another plugin's section before the area, in the large-art layout either", async () => {
    const home = fakeHome({ label: "grid" });
    home.grid.removeAttribute("role");
    const b = await shown({ home });
    const section = home.page.createElement("div");
    section.setAttribute("data-home-section", "after-recents");
    b.home.root()?.before(section);
    home.box.classList.add("BigArtMode");
    b.port.hideNative?.("recents");
    expect(section.style.display).toBe("");
    expect(home.recents.style.display).toBe("none");
  });

  it("are never another plugin's section that holds tabs of its own", async () => {
    const b = await shown();
    const section = b.home.page.createElement("div");
    section.setAttribute("data-home-section", "end");
    section.append(b.home.page.createElement("div"));
    section.firstElementChild?.setAttribute("role", "tablist");
    b.home.box.append(section);
    b.port.hideNative?.("tabs");
    expect(section.style.display).toBe("");
    expect(b.home.tabs.style.display).toBe("none");
  });

  it("stay hidden when the hidden row stops carrying the client's name for it", async () => {
    const b = await shown();
    b.port.hideNative?.("recents");
    b.home.grid.remove();
    b.home.box.append(b.home.page.createElement("div"));
    await b.home.frame();
    expect(b.home.recents.style.display).toBe("none");
  });

  it("come back when a copy that ended without showing them left them hidden", async () => {
    const home = fakeHome();
    home.tabs.style.display = "none";
    home.tabs.setAttribute("data-ds-hidden", "tabs");
    await shown({ home });
    expect(home.tabs.style.display).toBe("");
    expect(home.tabs.hasAttribute("data-ds-hidden")).toBe(false);
  });
});

const TOP_ID = "deck-shelves-home-top";
const topContent = () => createElement("div", { className: "rewind" }, "rewind");

/** An area and the block above it, mounted as the core does, both marked ready. */
async function topped(given: Given = {}) {
  const b = bound(given);
  const handle = b.port.mount(content, vi.fn());
  const top = b.port.mountTop?.(topContent, vi.fn());
  top?.ready();
  const tree = await loaderTree(b.loader.components);
  stops.push(tree.leave);
  await act(async () => handle.ready());
  return { ...b, handle, top, block: () => b.home.page.getElementById(TOP_ID) };
}

const CARD_BOX = { width: 134, height: 206, art: 206 };

// The block draws something: jsdom lays nothing out, so it is given a height.
async function drawing(b: Awaited<ReturnType<typeof topped>>) {
  sized(b.block() as HTMLElement, { width: 800, height: 120 });
  b.home.box.append(b.home.page.createElement("section"));
  await b.home.frame();
}

// A column of stops beside the Home, from the window's top, as one drawn next to the Quick Access
// menu: none of it is the header.
function columnBeside(page: Document) {
  const column = page.createElement("div");
  for (const top of [0, 117, 178]) {
    const stop = column.appendChild(page.createElement("div"));
    stop.className = "Focusable";
    stop.getBoundingClientRect = () => new DOMRect(210, top, 280, 55);
  }
  page.body.append(column);
  return column;
}

interface Laid {
  block: number;
  /** The recents row's height, or the area's first shelf's while the recents are hidden. */
  row: number;
  /** How far the row's first card starts below the row's top. */
  label: number;
  /** How much less than the room it reaches up into the content's padding grows the block by. */
  less?: number;
}

// The client's header, a bar 40 high holding a stop narrower than it, and the Home under it from
// 16 down, laid out as a page would: the block in the layout, then the recents row or the area,
// each moved by its margins.
async function laidOut(b: Awaited<ReturnType<typeof topped>>, laid: Laid) {
  Object.assign(b.home.view, { innerHeight: 534 });
  const header = sized(b.home.page.createElement("div"), { width: 800, height: 40 });
  const stop = sized(b.home.page.createElement("div"), { left: 40, width: 558, height: 40 });
  stop.className = "Focusable";
  header.append(stop);
  b.home.page.body.prepend(header);
  header.id = "header";
  const block = b.block() as HTMLElement;
  const area = b.home.root() as HTMLElement;
  const px = (value: string) => Number.parseFloat(value || "0");
  // The core's card takes the room the block reaches up into on top of its own, its padding
  // giving some of it back.
  const reach = () => px(block.style.getPropertyValue("--ds-home-top-reach"));
  const tall = () => laid.block + (reach() && reach() - (laid.less ?? 0));
  Object.defineProperty(block, "offsetHeight", { configurable: true, get: tall });
  const foot = () => 16 + px(block.style.marginTop) + tall();
  const rowTop = () => foot() + px(block.style.marginBottom) + px(area.style.marginTop);
  const rect = (el: HTMLElement, top: () => number, height: number) => {
    el.getBoundingClientRect = () => new DOMRect(0, top(), 134, height);
  };
  const hidden = b.home.recents.style.display === "none";
  const shelf = () => {
    const made = area.appendChild(b.home.page.createElement("div"));
    made.setAttribute("data-shelfid", "s1");
    return made;
  };
  const row = hidden ? shelf() : b.home.recents;
  const card = clientCard(b.home.page, CARD_BOX);
  card.setAttribute("data-ds-card", "");
  (hidden ? row : b.home.grid).append(card);
  block.getBoundingClientRect = () => {
    const top = foot() - tall() + px(block.style.top);
    return new DOMRect(0, top, 800, tall());
  };
  rect(row, rowTop, laid.row);
  rect(card, () => rowTop() + laid.label, CARD_BOX.height);
  b.home.box.append(b.home.page.createElement("section"));
  await b.home.frame();
  return { block, row, card };
}

describe("the block above the recents", () => {
  it("is put right before the recents row's block, beside it, once the area is", async () => {
    const b = bound();
    const handle = b.port.mount(content, vi.fn());
    b.port.mountTop?.(topContent, vi.fn()).ready();
    const tree = await loaderTree(b.loader.components);
    stops.push(tree.leave);
    expect(b.home.page.getElementById(TOP_ID)).toBeNull();
    await act(async () => handle.ready());
    const block = b.home.page.getElementById(TOP_ID);
    expect(block?.nextElementSibling).toBe(b.home.recents);
    expect(block?.getAttribute("data-ds-own")).toBe("top");
    expect(block?.textContent).toBe("rewind");
    expect(b.loader.components.has("DeckShelvesHomeTop")).toBe(true);
  });

  it("stays out of the hidden recents block, the area keeping the room while empty", async () => {
    const b = await topped();
    b.port.hideNative?.("recents");
    const block = b.block() as HTMLElement;
    expect(b.home.recents.style.display).toBe("none");
    expect(block.nextElementSibling).toBe(b.home.recents);
    expect(b.home.recents.contains(block)).toBe(false);
    expect(block.style.marginTop).toBe("");
    expect(b.home.root()?.style.marginTop).toBe("56px");
  });

  it("takes the header's room from the area while it draws something", async () => {
    const b = await topped();
    const show = b.port.hideNative?.("recents");
    await drawing(b);
    expect(b.home.root()?.style.marginTop).toBe("");
    show?.();
    expect(b.home.root()?.style.marginTop).toBe("");
  });

  it("lies over a recents row it would push past the window's foot, pushing nothing", async () => {
    const b = await topped();
    b.home.box.classList.add("BigArtMode");
    const { block } = await laidOut(b, { block: 120, row: 600, label: 96 });
    expect(block.style.zIndex).toBe("1");
    expect(block.getBoundingClientRect().top).toBe(0);
    expect(block.style.getPropertyValue("--ds-home-top-reach")).toBe("40px");
    expect(block.style.marginBottom).toBe("-160px");
    expect(block.style.marginTop).toBe("");
  });

  it("pushes down a recents row that still ends above the window's foot", async () => {
    const b = await topped();
    Object.assign(b.home.view, { innerHeight: 534 });
    sized(b.home.recents, { width: 800, height: 300 });
    await drawing(b);
    const block = b.block() as HTMLElement;
    expect(block.style.top).toBe("");
    expect(block.style.marginBottom).toBe("");
    expect(b.home.root()?.style.marginTop).toBe("");
  });

  it("lies over the area's first shelf drawn full page while the recents are hidden", async () => {
    const b = await topped();
    Object.assign(b.home.view, { innerHeight: 534 });
    const row = b.home.page.createElement("div");
    row.setAttribute("data-shelfid", "s1");
    row.setAttribute("data-ds-full-page", "true");
    b.home.root()?.append(sized(row, { width: 800, height: 600 }));
    b.port.hideNative?.("recents");
    await drawing(b);
    expect(b.block()?.style.marginBottom).toBe("-120px");
    expect(b.home.root()?.style.marginTop).toBe("56px");
  });

  it.each([
    ["data-ds-slh", "1"],
    ["data-ds-theme-hero-fullscreen", "true"],
  ])("lies over the shelf in the recents' place while %s lays the Home out large", async (mark, value) => {
    const b = await topped();
    Object.assign(b.home.view, { innerHeight: 534 });
    const row = b.home.page.createElement("div");
    row.setAttribute("data-shelfid", "s1");
    row.setAttribute("data-ds-recents", "true");
    b.home.root()?.setAttribute(mark, value);
    b.home.root()?.append(sized(row, { width: 800, height: 600 }));
    b.port.hideNative?.("recents");
    await drawing(b);
    expect(b.block()?.style.marginBottom).toBe("-120px");
  });

  it("lies over the label of a row it would push past the foot, its cards whole", async () => {
    const b = await topped();
    // The client's row draws on layers of its own, as its art and its badges are.
    for (const layer of ["relative;z-index:2", "absolute;z-index:20"]) {
      const made = b.home.recents.appendChild(b.home.page.createElement("div"));
      made.style.cssText = `position:${layer}`;
    }
    const { block, card } = await laidOut(b, { block: 144, row: 397, label: 96 });
    expect(block.style.marginBottom).toBe("-96px");
    expect(block.style.zIndex).toBe("21");
    const cards = card.getBoundingClientRect();
    expect(cards.top).toBeGreaterThanOrEqual(block.getBoundingClientRect().bottom);
    expect(cards.bottom).toBeLessThanOrEqual(534);
  });

  it("leaves the row in its place when it fits in the room of the row's label", async () => {
    const b = await topped();
    const { block, card } = await laidOut(b, { block: 40, row: 600, label: 96 });
    expect(block.style.marginBottom).toBe("-64px");
    expect(card.getBoundingClientRect().top).toBe(16 + 96);
    expect(block.getBoundingClientRect().bottom).toBeLessThan(16 + 96);
  });

  it("lies over the title of a first shelf with hero art alone, or plain cards", async () => {
    const b = await topped();
    b.port.hideNative?.("recents");
    const { row } = await laidOut(b, { block: 144, row: 600, label: 38 });
    row.setAttribute("data-ds-hero", "true");
    Object.assign(b.home.view, { innerWidth: 900 });
    b.home.view.dispatchEvent(new Event("resize"));
    await b.home.frame();
    expect(b.block()?.style.marginBottom).toBe("-38px");
    expect(b.block()?.style.zIndex).toBe("1");
    row.removeAttribute("data-ds-hero");
    b.home.box.classList.add("BigArtMode");
    b.home.view.dispatchEvent(new Event("resize"));
    await b.home.frame();
    expect(b.block()?.style.marginBottom).toBe("-38px");
  });

  it("keeps a row that fits as far from it as the row is from the header without it", async () => {
    const b = await topped();
    const { block, row } = await laidOut(b, { block: 144, row: 300, label: 96 });
    const gap = () => row.getBoundingClientRect().top - block.getBoundingClientRect().bottom;
    expect(block.style.marginBottom).toBe("-24px");
    expect(gap()).toBe(16 - 40);
    const shown = b.port.hideNative?.("recents");
    const shelf = await laidOut(b, { block: 144, row: 300, label: 38 });
    expect(shelf.block.style.marginBottom).toBe("32px");
    expect(shelf.row.getBoundingClientRect().top - shelf.block.getBoundingClientRect().bottom).toBe(
      16 + 56 - 40,
    );
    shown?.();
  });

  it("reaches up to the window's top in the layout too, its content below the header", async () => {
    const b = await topped();
    for (const laid of [{ row: 300 }, { row: 397 }]) {
      const { block } = await laidOut(b, { block: 144, label: 96, ...laid });
      expect(block.getBoundingClientRect().top).toBe(0);
      expect(block.style.marginTop).toBe("-16px");
      expect(block.style.getPropertyValue("--ds-home-top-reach")).toBe("40px");
    }
  });

  it("takes the header for its reach, never a column beside the Home", async () => {
    const b = await topped();
    const column = columnBeside(b.home.page);
    const { block } = await laidOut(b, { block: 144, row: 397, label: 96 });
    expect(block.style.getPropertyValue("--ds-home-top-reach")).toBe("40px");
    column.remove();
  });

  it("keeps the header's reach when the recents change under the Quick Access menu", async () => {
    const b = await topped();
    await laidOut(b, { block: 144, row: 397, label: 96 });
    vi.spyOn(b.home.page, "hasFocus").mockReturnValue(false);
    const column = columnBeside(b.home.page);
    b.port.hideNative?.("recents");
    const { block, card } = await laidOut(b, { block: 144, row: 600, label: 182 });
    expect(block.style.getPropertyValue("--ds-home-top-reach")).toBe("40px");
    expect(card.getBoundingClientRect().top).toBe(16 + 56 + 182);
    column.remove();
  });

  it("goes by its own height, however the content grows it for the room above", async () => {
    const b = await topped();
    b.port.hideNative?.("recents");
    const { block, card } = await laidOut(b, { block: 144, row: 600, label: 182, less: 20 });
    for (let look = 0; look < 2; look++) {
      b.home.box.append(b.home.page.createElement("section"));
      await b.home.frame();
      expect(block.getBoundingClientRect().bottom).toBe(144 + 20);
      expect(card.getBoundingClientRect().top).toBe(16 + 56 + 182);
    }
  });

  it("measures again once the client's header is drawn", async () => {
    const b = await topped();
    const { block } = await laidOut(b, { block: 144, row: 397, label: 96 });
    const header = b.home.page.getElementById("header") as HTMLElement;
    const drawn = header.getBoundingClientRect;
    header.getBoundingClientRect = () => new DOMRect();
    Object.assign(b.home.view, { innerWidth: 900 });
    b.home.view.dispatchEvent(new Event("resize"));
    await b.home.frame();
    expect(block.style.getPropertyValue("--ds-home-top-reach")).toBe("");
    header.getBoundingClientRect = drawn;
    b.home.box.append(b.home.page.createElement("section"));
    await b.home.frame();
    expect(block.style.getPropertyValue("--ds-home-top-reach")).toBe("40px");
  });

  it("stops measuring for a header that is not drawn until a size changes", async () => {
    const b = await topped();
    const { block } = await laidOut(b, { block: 144, row: 397, label: 96 });
    const header = b.home.page.getElementById("header") as HTMLElement;
    const drawn = header.getBoundingClientRect;
    header.getBoundingClientRect = () => new DOMRect();
    Object.assign(b.home.view, { innerWidth: 900 });
    b.home.view.dispatchEvent(new Event("resize"));
    for (let look = 0; look < 8; look++) {
      b.home.box.append(b.home.page.createElement("section"));
      await b.home.frame();
    }
    header.getBoundingClientRect = drawn;
    b.home.box.append(b.home.page.createElement("section"));
    await b.home.frame();
    expect(block.style.getPropertyValue("--ds-home-top-reach")).toBe("");
    Object.assign(b.home.view, { innerWidth: 854 });
    b.home.view.dispatchEvent(new Event("resize"));
    await b.home.frame();
    expect(block.style.getPropertyValue("--ds-home-top-reach")).toBe("40px");
  });

  it("leaves a shelf whose title has room for it where it stands, measured again", async () => {
    const b = await topped();
    b.port.hideNative?.("recents");
    const { card } = await laidOut(b, { block: 144, row: 600, label: 182 });
    for (const innerWidth of [854, 900]) {
      Object.assign(b.home.view, { innerWidth });
      b.home.view.dispatchEvent(new Event("resize"));
      await b.home.frame();
      expect(card.getBoundingClientRect().top).toBe(16 + 56 + 182);
    }
  });

  it("brings the page back to its top whenever the focus comes into it", async () => {
    const b = await topped();
    const button = b.block()?.appendChild(b.home.page.createElement("button"));
    b.home.box.scrollTop = 139;
    button?.focus();
    expect(b.home.box.scrollTop).toBe(0);
  });

  it("measures again once the window changes size", async () => {
    const b = await topped();
    b.home.box.classList.add("BigArtMode");
    Object.assign(b.home.view, { innerHeight: 534 });
    sized(b.home.recents, { width: 800, height: 600 });
    await drawing(b);
    expect(b.block()?.style.marginBottom).toBe("-120px");
    Object.assign(b.home.view, { innerHeight: 800 });
    b.home.view.dispatchEvent(new Event("resize"));
    await b.home.frame();
    expect(b.block()?.style.marginBottom).toBe("");
    expect(b.block()?.style.top).toBe("");
  });

  it("lies over the recents' label alone once the client's large art is off", async () => {
    const b = await topped();
    b.home.box.classList.add("BigArtMode");
    const { block } = await laidOut(b, { block: 144, row: 600, label: 96 });
    expect(block.style.marginBottom).toBe("-184px");
    b.home.box.classList.remove("BigArtMode");
    b.home.view.dispatchEvent(new Event("resize"));
    await b.home.frame();
    expect(block.style.marginBottom).toBe("-96px");
    expect(block.style.top).toBe("");
    expect(block.getBoundingClientRect().top).toBe(0);
  });

  it("leaves no room while it draws nothing and the recents show", async () => {
    const b = await topped();
    expect(b.block()?.style.marginTop).toBe("");
    expect(b.home.root()?.style.marginTop).toBe("");
  });

  it("goes back before the recents row of the Home the client builds anew", async () => {
    const b = await topped();
    b.home.leave();
    await b.home.frame();
    b.home.build();
    await b.home.frame();
    expect(b.block()?.nextElementSibling).toBe(b.home.recents);
    expect(b.home.root()?.previousElementSibling).toBe(b.home.recents);
  });

  it("goes before the area on a Home whose row is unknown, never taken for the row", async () => {
    const home = fakeHome({ label: "grid" });
    home.grid.removeAttribute("role");
    const b = await topped({ home });
    expect(b.block()?.nextElementSibling).toBe(b.home.root());
    home.box.classList.add("BigArtMode");
    b.port.hideNative?.("recents");
    expect(home.recents.style.display).toBe("none");
    expect(b.block()?.style.display).toBe("block");
    expect(b.block()?.nextElementSibling).toBe(home.recents);
  });

  it("leaves with its component when removed, and the area takes the room back", async () => {
    const b = await topped();
    b.port.hideNative?.("recents");
    await drawing(b);
    await act(async () => b.top?.remove());
    expect(b.block()).toBeNull();
    expect(b.loader.components.has("DeckShelvesHomeTop")).toBe(false);
    expect(b.home.root()?.style.marginTop).toBe("56px");
  });
});

describe("what draws the area", () => {
  it("is the plugin's own root where the loader takes no component", async () => {
    const b = bound({ routerHook: {} });
    const handle = b.port.mount(content, vi.fn());
    await act(async () => handle.ready());
    expect(drawnIn(b.home)).toBe("shelves");
    await act(async () => handle.remove());
    expect(b.home.page.getElementById(ROOT_ID)).toBeNull();
  });

  it("is the plugin's own root while the loader's component is late", async () => {
    fakeWaits();
    const warned = vi.spyOn(quietLog, "warn");
    const b = bound();
    const handle = b.port.mount(content, vi.fn());
    await act(async () => handle.ready());
    await wait(7_999);
    expect(drawnIn(b.home)).toBe("");
    await wait(1);
    expect(drawnIn(b.home)).toBe("shelves");
    expect(warned).toHaveBeenCalledTimes(1);

    const tree = await loaderTree(b.loader.components);
    stops.push(tree.leave);
    expect(b.home.page.querySelectorAll(".deck-shelves-root")).toHaveLength(1);
    expect(b.home.root()?.firstElementChild?.className).toBe("deck-shelves-root");
  });

  it("is one draw of the loader's component when the loader draws it twice", async () => {
    const b = bound();
    const handle = b.port.mount(content, vi.fn());
    const twice = new Map(b.loader.components);
    for (const [name, component] of b.loader.components) twice.set(`${name} again`, component);
    const tree = await loaderTree(twice);
    stops.push(tree.leave);
    await act(async () => handle.ready());
    expect(b.home.page.querySelectorAll(".deck-shelves-root")).toHaveLength(1);

    const [first] = twice.keys();
    twice.delete(`${first} again`);
    await tree.draw();
    expect(b.home.page.querySelectorAll(".deck-shelves-root")).toHaveLength(1);
    expect(drawnIn(b.home)).toBe("shelves");
  });

  it("is the loader's component alone while it is drawn", async () => {
    fakeWaits();
    const warned = vi.spyOn(quietLog, "warn");
    const b = await shown();
    await wait(60_000);
    expect(warned).not.toHaveBeenCalled();
    expect(b.home.root()?.firstElementChild?.className).toBe("deck-shelves-root");
  });

  it("tells the core when the area throws while it is drawn, and draws nothing more", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const b = bound();
    const failed = vi.fn();
    const handle = b.port.mount(() => {
      throw new Error("no shelves today");
    }, failed);
    const tree = await loaderTree(b.loader.components);
    stops.push(tree.leave);
    await act(async () => handle.ready());
    expect(failed.mock.calls).toEqual([["no shelves today"]]);
    expect(drawnIn(b.home)).toBe("");
  });

  it("ends an area that failed: its root goes and the client's blocks show again", async () => {
    const b = bound();
    b.port.hideNative?.("recents");
    b.port.hideNative?.("tabs");
    const failed = vi.fn();
    const handle = b.port.mount(() => {
      throw new Error("no shelves today");
    }, failed);
    const tree = await loaderTree(b.loader.components);
    stops.push(tree.leave);
    await act(async () => handle.ready());
    expect(failed).toHaveBeenCalledTimes(1);
    expect(b.home.root()).toBeNull();
    expect([b.home.recents.style.display, b.home.tabs.style.display]).toEqual(["", ""]);
    expect(b.loader.components.size).toBe(0);
    b.home.build();
    await b.home.frame();
    expect(b.home.root()).toBeNull();
  });

  it("fails the area, and spares the loader's draw, when the client will not carry it", async () => {
    const refusing = () => {
      throw new Error("not here");
    };
    const b = bound({ dom: { createRoot, createPortal: refusing } });
    const failed = vi.fn();
    const handle = b.port.mount(content, failed);
    const tree = await loaderTree(b.loader.components);
    stops.push(tree.leave);
    await act(async () => handle.ready());
    expect(failed.mock.calls).toEqual([["The client gave no way to draw on the Home."]]);
    expect(b.home.root()).toBeNull();
  });

  it("fails the area on a client that gives no way to draw it", async () => {
    const b = bound({ routerHook: {}, dom: null });
    const failed = vi.fn();
    const handle = b.port.mount(content, failed);
    await act(async () => handle.ready());
    expect(failed.mock.calls).toEqual([["The client gave no way to draw on the Home."]]);
  });

  it("takes the place of an area the core mounted before", async () => {
    const b = await shown();
    const first = b.home.root();
    const handle = b.port.mount(content, vi.fn());
    await b.tree.draw();
    await act(async () => handle.ready());
    expect(first?.isConnected).toBe(false);
    expect(b.home.page.querySelectorAll(".deck-shelves-root")).toHaveLength(1);
  });
});

describe("the look of the client's cards, read where the area is put", () => {
  const cards = (home: FakeHome, width = 134) =>
    [0, width + 12].map((left) => clientCard(home.page, { width, height: 201, art: 201, left }));
  const widthOf = (b: ReturnType<typeof bound>) =>
    b.port.cardAppearance?.current()?.measures?.width;

  // The row's inline display at each read of its cards.
  function displayAtReads(home: FakeHome): string[] {
    const seen: string[] = [];
    const find = home.recents.querySelectorAll.bind(home.recents);
    home.recents.querySelectorAll = ((selector: string) => {
      seen.push(home.recents.style.display);
      return find(selector);
    }) as typeof home.recents.querySelectorAll;
    return seen;
  }

  it("is read when the area is put, before the row is hidden", async () => {
    const home = fakeHome();
    home.grid.append(...cards(home));
    const shownAs = displayAtReads(home);
    const b = bound({ home, routerHook: {} });
    b.port.hideNative?.("recents");
    const handle = b.port.mount(content, vi.fn());
    await act(async () => handle.ready());
    expect(widthOf(b)).toBe(134);
    expect(shownAs[0]).toBe("");
    expect(home.recents.style.display).toBe("none");
  });

  it("is read off a hidden row put back in the layout for the read alone", async () => {
    const home = fakeHome();
    const b = bound({ home, routerHook: {} });
    b.port.hideNative?.("recents");
    const handle = b.port.mount(content, vi.fn());
    await act(async () => handle.ready());
    expect(home.recents.style.display).toBe("none");
    const shownAs = displayAtReads(home);
    home.grid.append(...cards(home));
    await home.frame();
    expect(shownAs.at(-1)).toBe("");
    expect(widthOf(b)).toBe(134);
    expect(home.recents.style.display).toBe("none");
    expect(home.recents.getAttribute("data-ds-hidden")).toBe("recents");
  });

  it("is read once the row gets its cards, when it had none", async () => {
    const b = await shown();
    const told = vi.fn();
    b.port.cardAppearance?.subscribe(told);
    expect(b.port.cardAppearance?.current()).toBeUndefined();
    b.home.grid.append(...cards(b.home));
    await b.home.frame();
    expect(widthOf(b)).toBe(134);
    b.home.grid.append(b.home.page.createElement("div"));
    await b.home.frame();
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("is read again when the Home's window changes size", async () => {
    const home = fakeHome();
    const drawn = cards(home);
    home.grid.append(...drawn);
    const b = await shown({ home });
    for (const [at, card] of drawn.entries())
      sized(card, { width: 200, height: 300, left: at * 212 });
    await home.frame();
    expect(widthOf(b)).toBe(134);
    home.view.dispatchEvent(new Event("resize"));
    await home.frame();
    expect(widthOf(b)).toBe(200);
  });

  /** The client's cards turn square, as another program's sheet makes them. */
  const squared = (drawn: readonly HTMLElement[]) => {
    for (const [at, card] of drawn.entries())
      sized(card, { width: 201, height: 201, left: at * 213 });
  };

  it("is read again when the client's cards change shape, and not while they keep it", async () => {
    const home = fakeHome();
    const observers: { heard: () => void; of: Element[] }[] = [];
    Object.assign(home.view, {
      ResizeObserver: class {
        readonly of: Element[] = [];
        constructor(heard: () => void) {
          observers.push({ heard, of: this.of });
        }
        observe(el: Element) {
          this.of.push(el);
        }
        disconnect() {}
      },
    });
    const drawn = cards(home);
    home.grid.append(...drawn);
    const b = await shown({ home });
    const reads = displayAtReads(home);
    const hear = () => {
      for (const { heard } of [...observers]) heard();
    };
    // Past the time a shape takes to count, in whole.
    const tell = async () => {
      hear();
      await new Promise((done) => setTimeout(done, 250));
      await home.frame();
    };
    expect(observers).toHaveLength(1);
    expect(observers[0]?.of).toEqual([drawn[0]]);
    await tell();
    expect(reads).toHaveLength(0);

    // Wider on its way, and back before it rests.
    for (const width of [150, 180, 134]) {
      sized(drawn[0] as HTMLElement, { width, height: 201, left: 0 });
      hear();
    }
    await tell();
    expect(reads).toHaveLength(0);

    squared(drawn);
    await tell();
    expect(widthOf(b)).toBe(201);
    const after = reads.length;
    await tell();
    expect(reads).toHaveLength(after);
    expect(observers).toHaveLength(1);

    // Out of the layout, as in a hidden row, the cards have no shape to tell.
    for (const card of drawn) sized(card, { width: 0, height: 0 });
    await tell();
    expect(reads).toHaveLength(after);
    expect(widthOf(b)).toBe(201);
  });

  it("is read again off the hidden row when a sheet comes, and when the Home comes back", async () => {
    const home = fakeHome();
    const drawn = cards(home);
    home.grid.append(...drawn);
    const b = await shown({ home });
    b.port.hideNative?.("recents");
    squared(drawn);
    home.page.head.append(home.page.createElement("style"));
    await home.frame();
    expect(widthOf(b)).toBe(201);
    expect(home.recents.style.display).toBe("none");

    for (const [at, card] of drawn.entries())
      sized(card, { width: 134, height: 201, left: at * 146 });
    const back = home.leave();
    await home.frame();
    back();
    await home.frame();
    expect(widthOf(b)).toBe(134);
  });
});

describe("what of the client's lies over the Home", () => {
  it("is a side menu or another window with the input, told as it comes and goes", async () => {
    const home = fakeHome();
    const menus = { m_eOpenSideMenu: 0 };
    Object.assign(home.store.WindowStore.GamepadUIMainWindowInstance, { m_MenuStore: menus });
    const input = vi.spyOn(home.page, "hasFocus").mockReturnValue(true);
    const b = await shown({ home });
    const heard = vi.fn();
    b.port.covered?.subscribe(heard);
    expect(b.port.covered?.current()).toBe(false);
    input.mockReturnValue(false);
    home.view.dispatchEvent(new FocusEvent("blur"));
    expect(b.port.covered?.current()).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    // The input comes back a moment before the client marks its menu closed.
    input.mockReturnValue(true);
    menus.m_eOpenSideMenu = 2;
    home.view.dispatchEvent(new FocusEvent("focus"));
    expect(heard).toHaveBeenCalledTimes(1);
    menus.m_eOpenSideMenu = 0;
    await home.frame();
    expect(b.port.covered?.current()).toBe(false);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("is nothing once the area is off the Home", async () => {
    const home = fakeHome();
    vi.spyOn(home.page, "hasFocus").mockReturnValue(false);
    const b = await shown({ home });
    const heard = vi.fn();
    b.port.covered?.subscribe(heard);
    expect(b.port.covered?.current()).toBe(true);
    await act(async () => b.handle.remove());
    expect(b.port.covered?.current()).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe("the layer over the client's focus ring", () => {
  const LAYER_ID = "deck-shelves-home-above-focus";
  const badge = () => createElement("div", { className: "badge" }, "badge");

  // The client's layer over the whole Home, where it draws the ring.
  function ringLayer(b: ReturnType<typeof bound>) {
    const ring = b.home.page.createElement("div");
    ring.style.cssText = "position:absolute;pointer-events:none;z-index:10000;";
    b.home.box.append(ring);
    return ring;
  }

  async function layered(withRing: boolean) {
    const b = bound();
    if (withRing) ringLayer(b);
    const handle = b.port.mount(content, vi.fn());
    const layer = b.port.aboveFocus?.(badge, vi.fn());
    layer?.ready();
    const tree = await loaderTree(b.loader.components);
    stops.push(tree.leave);
    await act(async () => handle.ready());
    return { ...b, layer, node: () => b.home.page.getElementById(LAYER_ID) };
  }

  it("sits just above the client's layer, takes no input and leaves with the core", async () => {
    const b = await layered(true);
    const node = b.node();
    expect(node?.parentElement).toBe(b.home.box);
    expect(node?.style.zIndex).toBe("10001");
    expect(node?.style.pointerEvents).toBe("none");
    expect(node?.textContent).toBe("badge");
    await act(async () => b.layer?.remove());
    expect(b.node()).toBeNull();
  });

  it("is not put where the Home has no such layer of the client's", async () => {
    const b = await layered(false);
    expect(b.node()).toBeNull();
  });
});
