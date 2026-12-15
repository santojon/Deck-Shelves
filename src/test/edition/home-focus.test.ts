// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cardAppearance } from "../../ports/home/appearance";
import { hiddenBlocks } from "../../ports/home/blocks";
import { homeFocus, type Reach } from "../../ports/home/focus";
import { tileIn } from "../../ports/home/tiles";
import { clientCard, type FakeHome, fakeHome } from "./fake-home";
import { quietLog } from "./fake-loader";
import { fakeNavigation, pad } from "./fake-navigation";

let open: FakeHome[] = [];
let stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops) stop();
  for (const home of open) home.close();
  open = [];
  stops = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const fakeWaits = () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
// What the page's observers heard is told once the task that changed the page is done.
const told = () => new Promise<void>((done) => queueMicrotask(done));

/** A Home with the plugin's area after the client's recents row, and the focus on it. */
function world() {
  const home = fakeHome();
  open.push(home);
  const navigation = fakeNavigation();
  const root = home.page.createElement("div");
  home.box.insertBefore(root, home.tabs);
  const state = { free: true };
  const look = cardAppearance({}, quietLog);
  const reach: Reach = {
    view: () => home.view,
    root: () => root,
    recents: () => home.recents,
    tile: (appId) => tileIn(look, home.recents, appId),
    free: () => state.free,
  };
  const focus = homeFocus(reach, quietLog);
  stops.push(() => focus.stop());

  function card(appId: number, deaf = false) {
    const made = home.page.createElement("div");
    made.setAttribute("data-ds-card", "game");
    made.setAttribute("data-appid", `${appId}`);
    return { element: made, node: navigation.node(made, { deaf }) };
  }
  function row(id: string, apps: number[] = []) {
    const made = root.appendChild(home.page.createElement("div"));
    made.setAttribute("data-shelfid", id);
    made.scrollIntoView = vi.fn();
    const cards = apps.map((appId) => card(appId).element);
    made.append(...cards);
    return { element: made, cards };
  }
  // One of the client's own tiles, which has no node on a client that runs ES modules.
  function tile(appId: number) {
    const made = clientCard(home.page, { width: 134, height: 201, art: 201 });
    made.querySelector("img")?.setAttribute("src", `/assets/${appId}/library_600x900.jpg`);
    made.tabIndex = 0;
    made.scrollIntoView = vi.fn();
    home.grid.append(made);
    return made;
  }
  const active = () => home.page.activeElement;
  return { home, navigation, root, state, focus, card, row, tile, active };
}

describe("the focus asked for a card of the plugin's rows", () => {
  it("goes to the app's card in the row, through the navigation", () => {
    const w = world();
    w.row("first", [10, 20]);
    const { cards } = w.row("second", [20, 30]);
    w.focus.ask({ row: "second", appId: 20 });
    expect(w.navigation.taken).toEqual([cards[0]]);
    expect(w.active()).toBe(cards[0]);
  });

  it("goes to the row's first card when no app is asked for", () => {
    const w = world();
    const { cards } = w.row("first", [10, 20]);
    w.focus.ask({ row: "first" });
    expect(w.active()).toBe(cards[0]);
  });

  it("goes past a card that only decorates the row, to the first one the navigation knows", () => {
    const w = world();
    const { element } = w.row("first");
    const plain = element.appendChild(w.home.page.createElement("div"));
    plain.setAttribute("data-ds-card", "decoration");
    const card = w.card(10);
    element.append(card.element);
    w.focus.ask({ row: "first" });
    expect(w.navigation.taken).toEqual([card.element]);
    expect(w.active()).toBe(card.element);
  });

  it("goes to the title of a row that is folded", () => {
    const w = world();
    const folded = w.row("folded");
    const title = folded.element.appendChild(w.home.page.createElement("div"));
    title.setAttribute("data-ds-title-position", "left");
    w.navigation.node(title);
    w.focus.ask({ row: "folded" });
    expect(w.active()).toBe(title);
  });

  it("scrolls to a row that shows a title the navigation does not know, and no card", async () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("open");
    const title = element.appendChild(w.home.page.createElement("button"));
    title.setAttribute("data-ds-title-position", "left");
    w.focus.ask({ row: "open" });
    expect(element.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(w.active()).toBe(w.home.page.body);
    const card = w.card(10);
    element.append(card.element);
    await told();
    expect(w.active()).toBe(card.element);
  });

  it("never puts the document's focus alone on a card the navigation does not know", () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first");
    const plain = element.appendChild(w.home.page.createElement("div"));
    plain.setAttribute("data-ds-card", "game");
    plain.setAttribute("data-appid", "10");
    plain.tabIndex = -1;
    w.focus.ask({ row: "first", appId: 10 });
    expect(w.active()).toBe(w.home.page.body);
    w.focus.ask({ row: "first" });
    expect(w.active()).toBe(w.home.page.body);
    expect(element.scrollIntoView).not.toHaveBeenCalled();
  });

  it("never puts the document's focus alone on a card whose node cannot take it", () => {
    const w = world();
    const { element } = w.row("first");
    const card = w.card(10);
    card.element.tabIndex = -1;
    Reflect.deleteProperty(card.node, "BTakeFocus");
    element.append(card.element);
    w.focus.ask({ row: "first", appId: 10 });
    expect(w.active()).toBe(w.home.page.body);
  });

  it("leaves a text field of the client's alone for a card that can take no focus", () => {
    const w = world();
    const field = w.home.page.body.appendChild(w.home.page.createElement("input"));
    field.focus();
    const { element } = w.row("first");
    const plain = element.appendChild(w.home.page.createElement("div"));
    plain.setAttribute("data-ds-card", "game");
    plain.setAttribute("data-appid", "10");
    w.focus.ask({ row: "first", appId: 10 });
    expect(w.active()).toBe(field);
  });

  it("takes the document's focus off a text field of the client's before it moves", () => {
    const w = world();
    const field = w.home.page.body.appendChild(w.home.page.createElement("input"));
    field.focus();
    const blurred = vi.spyOn(field, "blur");
    const { cards } = w.row("first", [10]);
    w.focus.ask({ row: "first" });
    expect(blurred).toHaveBeenCalledTimes(1);
    expect(w.active()).toBe(cards[0]);
  });

  it("makes the navigation's context the active one when the active one lacks the card", () => {
    const w = world();
    w.row("first", [10]);
    w.navigation.controller.m_ActiveContext = { m_rgGamepadNavigationTrees: [] };
    w.focus.ask({ row: "first" });
    expect(w.navigation.woken).toEqual([true]);
  });
});

describe("a request that cannot land at once", () => {
  it("lands when the card is drawn after it was asked for", async () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first");
    w.focus.ask({ row: "first", appId: 10 });
    expect(w.navigation.taken).toEqual([]);
    const late = w.card(10).element;
    element.append(late);
    await told();
    expect(w.active()).toBe(late);
  });

  it("scrolls to the row once, so a row far down draws its cards", async () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("far");
    w.focus.ask({ row: "far", appId: 10 });
    await wait(300);
    expect(element.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("is tried again while the navigation does not move to the card", async () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first");
    const stale = w.card(10, true);
    element.append(stale.element);
    w.focus.ask({ row: "first", appId: 10 });
    expect(w.navigation.taken).toHaveLength(1);
    await wait(100);
    expect(w.navigation.taken).toHaveLength(2);
    stale.node.deaf = false;
    await wait(200);
    expect(w.active()).toBe(stale.element);
    await wait(10_000);
    expect(w.navigation.taken).toHaveLength(3);
  });

  it("is not pushed again by what the page does between two tries", async () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first");
    element.append(w.card(10, true).element);
    w.focus.ask({ row: "first", appId: 10 });
    element.append(w.home.page.createElement("span"));
    w.tile(70).focus();
    await told();
    expect(w.navigation.taken).toHaveLength(1);
    await wait(100);
    expect(w.navigation.taken).toHaveLength(2);
  });

  it("is given up after seven tries in about six seconds", async () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first");
    element.append(w.card(10, true).element);
    w.focus.ask({ row: "first", appId: 10 });
    await wait(6_299);
    expect(w.navigation.taken).toHaveLength(6);
    await wait(1);
    expect(w.navigation.taken).toHaveLength(7);
    expect(vi.getTimerCount()).toBe(0);
    await wait(60_000);
    expect(w.navigation.taken).toHaveLength(7);
  });

  it("waits while something else has the input, and lands once the Home is free", async () => {
    fakeWaits();
    const w = world();
    const { cards } = w.row("first", [10]);
    w.state.free = false;
    w.focus.ask({ row: "first" });
    await wait(300);
    expect(w.navigation.taken).toEqual([]);
    w.state.free = true;
    await wait(400);
    expect(w.active()).toBe(cards[0]);
  });

  it("gives way to a request made while its own card takes the focus", async () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first");
    const first = w.card(10);
    const second = w.card(20, true);
    element.append(first.element, second.element);
    const taking = first.node.BTakeFocus;
    first.node.BTakeFocus = () => {
      const taken = taking();
      w.focus.ask({ row: "first", appId: 20 });
      return taken;
    };
    w.focus.ask({ row: "first", appId: 10 });
    expect(w.navigation.taken).toEqual([first.element, second.element]);
    await wait(100);
    expect(w.navigation.taken).toHaveLength(3);
    await wait(200);
    expect(w.navigation.taken).toHaveLength(4);
    await wait(6_000);
    expect(w.navigation.taken).toHaveLength(8);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives way to a later request", async () => {
    fakeWaits();
    const w = world();
    const first = w.row("first");
    const { cards } = w.row("second", [20]);
    first.element.append(w.card(10, true).element);
    w.focus.ask({ row: "first", appId: 10 });
    w.focus.ask({ row: "second", appId: 20 });
    await wait(6_300);
    expect(w.navigation.taken).toEqual([first.element.firstElementChild, cards[0]]);
  });

  it.each([
    ["a direction", "vgp_ondirection"],
    ["a button", "vgp_onbuttondown"],
    ["the pointer", "pointerdown"],
    ["a key", "keydown"],
  ])("ends when the user presses %s", async (_, type) => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first");
    element.append(w.card(10, true).element);
    w.focus.ask({ row: "first", appId: 10 });
    pad(w.home.recents, type);
    await wait(6_300);
    expect(w.navigation.taken).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("a request and a button held down", () => {
  it("goes on while the button keeps sending its press", async () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first");
    const stale = w.card(10, true);
    element.append(stale.element);
    w.focus.ask({ row: "first", appId: 10 });
    pad(stale.element, "vgp_onbuttondown", { button: 4, is_repeat: true });
    stale.node.deaf = false;
    await wait(100);
    expect(w.active()).toBe(stale.element);
  });
});

describe("a request that landed", () => {
  it("takes back, a few times, a focus the client moves to its own row by itself", () => {
    fakeWaits();
    const w = world();
    const { cards } = w.row("first", [10]);
    const own = w.tile(70);
    w.focus.ask({ row: "first" });
    for (let turn = 0; turn < 5; turn++) {
      own.focus();
      expect(w.active()).toBe(cards[0]);
    }
    own.focus();
    expect(w.active()).toBe(own);
    expect(w.navigation.taken).toHaveLength(6);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("takes back the focus the navigation let go of, the document's still on the card", async () => {
    fakeWaits();
    const w = world();
    const { element, cards } = w.row("first", [10]);
    w.focus.ask({ row: "first" });
    w.navigation.drop();
    element.append(w.home.page.createElement("span"));
    await told();
    expect(w.navigation.taken).toEqual([cards[0], cards[0]]);
  });

  it("leaves a focus that went to another card of the plugin's", () => {
    fakeWaits();
    const w = world();
    const { cards } = w.row("first", [10, 20]);
    w.focus.ask({ row: "first" });
    w.navigation.taken.length = 0;
    w.navigation.node(cards[1]).BTakeFocus();
    expect(w.active()).toBe(cards[1]);
    expect(w.navigation.taken).toEqual([cards[1]]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves a focus that went somewhere outside the Home", () => {
    fakeWaits();
    const w = world();
    w.row("first", [10]);
    const menu = w.home.page.body.appendChild(w.home.page.createElement("button"));
    w.focus.ask({ row: "first" });
    menu.focus();
    expect(w.active()).toBe(menu);
  });

  it("takes it back from a text field of the client's", () => {
    fakeWaits();
    const w = world();
    const { cards } = w.row("first", [10]);
    const field = w.home.page.body.appendChild(w.home.page.createElement("input"));
    w.focus.ask({ row: "first" });
    field.focus();
    expect(w.active()).toBe(cards[0]);
  });

  it("leaves the focus where the user puts it", () => {
    fakeWaits();
    const w = world();
    w.row("first", [10]);
    const own = w.tile(70);
    w.focus.ask({ row: "first" });
    pad(own, "vgp_ondirection");
    own.focus();
    expect(w.active()).toBe(own);
  });

  it("is over five seconds after it landed, whatever the page does meanwhile", async () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first", [10]);
    const own = w.tile(70);
    w.focus.ask({ row: "first" });
    await wait(3_000);
    element.append(w.home.page.createElement("span"));
    await told();
    await wait(1_999);
    expect(vi.getTimerCount()).toBe(1);
    await wait(1);
    expect(vi.getTimerCount()).toBe(0);
    own.focus();
    expect(w.active()).toBe(own);
  });

  it("follows its card when the card is drawn anew as another element", async () => {
    fakeWaits();
    const w = world();
    const { element, cards } = w.row("first", [10]);
    w.focus.ask({ row: "first", appId: 10 });
    const anew = w.card(10).element;
    cards[0].replaceWith(anew);
    expect(element.contains(anew)).toBe(true);
    await told();
    expect(w.active()).toBe(anew);
  });

  it("does not move while something else has the input", () => {
    fakeWaits();
    const w = world();
    w.row("first", [10]);
    const own = w.tile(70);
    w.focus.ask({ row: "first" });
    w.state.free = false;
    own.focus();
    expect(w.active()).toBe(own);
  });
});

describe("the focus asked for the client's recents row", () => {
  it("goes to the tile of the app, which holds it as any element does", () => {
    const w = world();
    w.tile(70);
    const wanted = w.tile(80);
    w.focus.ask({ recents: true, appId: 80 });
    expect(w.active()).toBe(wanted);
    expect(wanted.scrollIntoView).not.toHaveBeenCalled();
    expect(w.navigation.taken).toEqual([]);
  });

  it("goes to the row's first tile, scrolled to first, when no app is asked for", () => {
    const w = world();
    const first = w.tile(70);
    w.tile(80);
    w.focus.ask({ recents: true });
    expect(w.active()).toBe(first);
    expect(first.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("stays on the tile that has it when no app is asked for", () => {
    const w = world();
    w.tile(70);
    const second = w.tile(80);
    second.focus();
    w.focus.ask({ recents: true });
    expect(w.active()).toBe(second);
    expect(second.scrollIntoView).not.toHaveBeenCalled();
  });

  it("goes through the navigation for a tile the client keeps a node for", () => {
    const w = world();
    const known = w.tile(70);
    w.navigation.node(known);
    w.focus.ask({ recents: true });
    expect(w.navigation.taken).toEqual([known]);
  });

  it("goes nowhere while the row is out of the layout", async () => {
    fakeWaits();
    const w = world();
    w.tile(70);
    w.home.recents.style.display = "none";
    w.focus.ask({ recents: true });
    await wait(6_300);
    expect(w.active()).toBe(w.home.page.body);
  });
});

describe("the focus given back", () => {
  it("goes to the very element that had it, with no scroll of the binding's own", () => {
    const w = world();
    const tab = w.home.tabs.appendChild(w.home.page.createElement("button"));
    tab.scrollIntoView = vi.fn();
    w.focus.back(tab);
    expect(w.active()).toBe(tab);
    expect(tab.scrollIntoView).not.toHaveBeenCalled();
  });

  it("goes nowhere when that element left the page and the focus was nowhere before", () => {
    fakeWaits();
    const w = world();
    const gone = w.home.page.createElement("button");
    w.focus.back(gone);
    w.focus.back(undefined);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("goes to the place that last had it when that element left the page", () => {
    const w = world();
    const { cards } = w.row("first", [10, 20]);
    w.focus.ask({ row: "first", appId: 20 });
    pad(w.root, "vgp_ondirection");
    w.tile(70).focus();
    w.navigation.taken.length = 0;
    w.focus.back(w.home.page.createElement("button"));
    expect(w.navigation.taken).toEqual([cards[1]]);
  });

  it("is not tried on an element that leaves the page while it waits", async () => {
    fakeWaits();
    const w = world();
    const stale = w.card(10, true).element;
    w.home.tabs.append(stale);
    w.focus.back(stale);
    expect(w.navigation.taken).toHaveLength(1);
    stale.remove();
    await wait(6_300);
    expect(w.navigation.taken).toHaveLength(1);
  });

  it("goes back to the card the focus last moved to, when it is restored", () => {
    const w = world();
    const { cards } = w.row("first", [10, 20]);
    w.focus.follow(w.root);
    w.navigation.node(cards[1]).BTakeFocus();
    w.navigation.taken.length = 0;
    w.tile(70).focus();
    w.focus.restore();
    expect(w.navigation.taken).toEqual([cards[1]]);
  });

  it("goes back to the place last asked for, when no card was moved to since", () => {
    const w = world();
    const first = w.tile(70);
    w.focus.ask({ recents: true });
    pad(w.home.tabs, "vgp_ondirection");
    w.home.tabs.appendChild(w.home.page.createElement("button")).focus();
    expect(w.active()).not.toBe(first);
    w.focus.restore();
    expect(w.active()).toBe(first);
  });

  it("restores nothing before the focus was anywhere", () => {
    fakeWaits();
    const w = world();
    w.row("first", [10]);
    w.focus.restore();
    expect(w.navigation.taken).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("what a request leaves behind", () => {
  it("is nothing once it is stopped: no timer, no listener, no observer", async () => {
    fakeWaits();
    const w = world();
    const added = vi.spyOn(w.home.view, "addEventListener");
    const removed = vi.spyOn(w.home.view, "removeEventListener");
    const observed = vi.spyOn(MutationObserver.prototype, "observe");
    const unobserved = vi.spyOn(MutationObserver.prototype, "disconnect");
    const followed = vi.spyOn(w.root, "removeEventListener");
    const { element } = w.row("first");
    element.append(w.card(10, true).element);
    w.focus.follow(w.root);
    w.focus.ask({ row: "first", appId: 10 });
    expect(added.mock.calls.length).toBeGreaterThan(0);
    expect(observed).toHaveBeenCalledTimes(1);
    unobserved.mockClear();
    w.focus.stop();
    expect(removed).toHaveBeenCalledTimes(added.mock.calls.length);
    expect(unobserved).toHaveBeenCalledTimes(1);
    expect(followed).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    element.append(w.card(10).element);
    await told();
    await wait(10_000);
    expect(w.navigation.taken).toHaveLength(1);
  });

  it("is nothing when it is stopped while its card takes the focus", () => {
    fakeWaits();
    const w = world();
    const { element } = w.row("first");
    const card = w.card(10, true);
    element.append(card.element);
    const taking = card.node.BTakeFocus;
    card.node.BTakeFocus = () => {
      w.focus.stop();
      return taking();
    };
    w.focus.ask({ row: "first", appId: 10 });
    expect(w.navigation.taken).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is nothing once it is over by itself", async () => {
    fakeWaits();
    const w = world();
    const added = vi.spyOn(w.home.view, "addEventListener");
    const removed = vi.spyOn(w.home.view, "removeEventListener");
    w.row("first", [10]);
    w.focus.ask({ row: "first" });
    await wait(5_000);
    expect(removed).toHaveBeenCalledTimes(added.mock.calls.length);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("the navigation's mark on a stop the plugin hides", () => {
  // The Home's tabs hidden, with a stop of theirs the navigation can still mark.
  function hiding(w: ReturnType<typeof world>) {
    const blocks = hiddenBlocks(() => w.focus.onward());
    stops.push(() => blocks.release(w.root));
    blocks.want("tabs");
    blocks.apply(w.root, w.home.recents);
    const stop = w.home.tabs.appendChild(w.home.page.createElement("div"));
    return { blocks, stop, mark: () => stop.classList.add("gpfocus") };
  }

  it("sends the focus from the recents row on to the area's first row", async () => {
    const w = world();
    const { cards } = w.row("first", [10, 20]);
    w.tile(1).focus();
    hiding(w).mark();
    await told();
    expect(w.navigation.taken).toEqual([cards[0]]);
    expect(w.active()).toBe(cards[0]);
  });

  it("gives it back to the area's card that still has the document's focus", async () => {
    const w = world();
    w.row("first", [10]);
    const { cards } = w.row("second", [20, 30]);
    cards[1]?.focus();
    hiding(w).mark();
    await told();
    expect(w.navigation.taken).toEqual([cards[1]]);
    expect(w.active()).toBe(cards[1]);
  });

  it("moves nothing when a marked stop only changes another class", async () => {
    const w = world();
    w.row("first", [10]);
    const { stop, mark } = hiding(w);
    mark();
    await told();
    // The user moves up to the recents row, which ends the request the mark made.
    w.home.view.dispatchEvent(new Event("keydown"));
    w.tile(1).focus();
    w.navigation.taken.length = 0;
    stop.classList.add("other");
    await told();
    expect(w.navigation.taken).toEqual([]);
  });

  it("moves nothing once the blocks are released", async () => {
    const w = world();
    w.row("first", [10]);
    const { blocks, mark } = hiding(w);
    blocks.release(w.root);
    mark();
    await told();
    expect(w.navigation.taken).toEqual([]);
  });

  it("moves nothing for a stop of a block that is shown again", async () => {
    const w = world();
    w.row("first", [10]);
    const { blocks, mark } = hiding(w);
    blocks.unwant("tabs");
    blocks.apply(w.root, w.home.recents);
    mark();
    await told();
    expect(w.navigation.taken).toEqual([]);
  });
});
