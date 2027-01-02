// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { nodeOf } from "../../client/focus";
import { type TopWayFrom, topWay } from "../../ports/home/top-way";
import { sized } from "./fake-home";
import { quietLog } from "./fake-loader";
import { BUTTONS, fakeNavigation, pad } from "./fake-navigation";

let ways: (() => void)[] = [];

afterEach(() => {
  for (const stop of ways) stop();
  ways = [];
  document.body.replaceChildren();
});

// An element laid out at a height of the page, as the client would draw it.
function laid<T extends HTMLElement>(el: T, top: number, height: number): T {
  sized(el, { width: 800, height });
  el.getBoundingClientRect = () => new DOMRect(0, top, 800, height);
  return el;
}

function element(parent: HTMLElement, top: number, height: number, attributes: string[] = []) {
  const el = laid(parent.appendChild(document.createElement("div")), top, height);
  for (const name of attributes) el.setAttribute(name, "");
  return el;
}

/** The header's field, the block under it, the recents row and the area, each with its stops. */
function home(options: { recents?: boolean; free?: boolean } = {}) {
  const navigation = fakeNavigation();
  const page = document.body;
  const header = element(page, 0, 40);
  const field = element(header, 0, 40);
  field.className = "Focusable";
  const block = element(page, 56, 120);
  const button = element(block, 80, 40);
  button.className = "sh-focusable";
  const recents = element(page, 180, options.recents === false ? 0 : 200);
  const tile = element(recents, 200, 160);
  const area = element(page, 400, 300);
  const row = element(area, 400, 200, ["data-shelfid"]);
  const card = element(row, 420, 160, ["data-ds-card"]);
  for (const stop of [field, button, tile, card]) navigation.node(stop);
  const shows = () => options.recents !== false;
  const from: TopWayFrom = {
    codes: () => BUTTONS,
    free: () => options.free !== false,
    recents: () => recents,
    tile: () => (shows() ? tile : undefined),
    area: () => area,
  };
  const way = topWay(from, () => block, quietLog);
  way.follow(document);
  ways.push(way.stop);
  const press = (at: Element, button: number) => pad(at, "vgp_ondirection", { button });
  return { navigation, way, block, field, button, recents, tile, card, press };
}

type Node = Record<string, unknown>;

// Children under a node that lays them out top to bottom, or side by side.
function holding(element: Element, children: Node[], layout = 1): Node {
  const made: Node = { m_element: element, m_rgChildren: children, GetLayout: () => layout };
  for (const child of children) child.m_Parent = made;
  return made;
}

const nodeFor = (element: Element) => nodeOf(element) as Node;

// The client's tree: the header's field, then the Home's own box beside the recents tile and the
// area's row, as the navigation keeps them.
function navigated(h: ReturnType<typeof home>): void {
  const row = h.card.parentElement as HTMLElement;
  const box = holding(document.body, []);
  const rowNode = holding(row, [nodeFor(h.card)], 2);
  const content = holding(row, [box, nodeFor(h.tile), rowNode]);
  holding(document.body, [nodeFor(h.field), content]);
}

// The row's first place holding a widget over the card, both stops unless told otherwise.
function stacked(h: ReturnType<typeof home>, known = true): HTMLElement {
  const row = h.card.parentElement as HTMLElement;
  const cell = element(row, 420, 160);
  cell.className = "ds-widget-cell";
  const over = element(cell, 420, 76, ["data-ds-card"]);
  cell.append(h.card);
  if (known) h.navigation.node(over);
  return over;
}

const drawsNothing = (h: ReturnType<typeof home>) => sized(h.block, { width: 800, height: 0 });

describe("the way to the block at the top of the Home", () => {
  it("goes down from the header's field to the block, and back up", () => {
    const h = home();
    const down = h.press(h.field, BUTTONS.DIR_DOWN);
    expect(down.defaultPrevented).toBe(true);
    expect(h.navigation.taken).toEqual([h.button]);
    h.press(h.button, BUTTONS.DIR_UP);
    expect(h.navigation.taken).toEqual([h.button, h.field]);
  });

  it("goes up from the recents row to the block, and down to its first tile", () => {
    const h = home();
    h.press(h.tile, BUTTONS.DIR_UP);
    h.press(h.button, BUTTONS.DIR_DOWN);
    expect(h.navigation.taken).toEqual([h.button, h.tile]);
  });

  it("goes up from the block to the client's stop right above it when it came from below", () => {
    const h = home();
    h.press(h.tile, BUTTONS.DIR_UP);
    h.press(h.button, BUTTONS.DIR_UP);
    expect(h.navigation.taken).toEqual([h.button, h.field]);
  });

  it("reaches the header's field from a block that lies a pixel above its room", () => {
    const h = home();
    laid(h.block, -1, 164);
    h.block.style.setProperty("--ds-home-top-reach", "40px");
    const unseen = element(document.body, 0, 0);
    unseen.className = "Focusable";
    h.navigation.node(unseen);
    h.press(h.tile, BUTTONS.DIR_UP);
    h.press(h.button, BUTTONS.DIR_UP);
    h.press(h.field, BUTTONS.DIR_DOWN);
    expect(h.navigation.taken).toEqual([h.button, h.field, h.button]);
  });

  it("goes by the area's first row while the recents row is hidden", () => {
    const h = home({ recents: false });
    h.press(h.card, BUTTONS.DIR_UP);
    h.press(h.button, BUTTONS.DIR_DOWN);
    expect(h.navigation.taken).toEqual([h.button, h.card]);
  });

  it("leaves to the client the moves that do not cross the block", () => {
    const h = home();
    const card = h.press(h.card, BUTTONS.DIR_UP);
    const side = h.press(h.tile, BUTTONS.DIR_LEFT);
    const below = h.press(h.tile, BUTTONS.DIR_DOWN);
    const prevented = [card, side, below].map((event) => event.defaultPrevented);
    expect(prevented).toEqual([false, false, false]);
    expect(h.navigation.taken).toEqual([]);
  });

  it("goes up from the area past the hidden recents while the block draws nothing", () => {
    const h = home({ recents: false });
    sized(h.block, { width: 800, height: 0 });
    h.recents.setAttribute("data-ds-hidden", "recents");
    navigated(h);
    const up = h.press(h.card, BUTTONS.DIR_UP);
    expect(up.defaultPrevented).toBe(true);
    expect(h.navigation.taken).toEqual([h.field]);
  });

  it("leaves up from the area to the client while its recents row shows", () => {
    const h = home();
    sized(h.block, { width: 800, height: 0 });
    navigated(h);
    const up = h.press(h.card, BUTTONS.DIR_UP);
    expect(up.defaultPrevented).toBe(false);
    expect(h.navigation.taken).toEqual([]);
  });

  it("leaves up in a stack to the widget over it, whether the block shows or not", () => {
    const h = home({ recents: false });
    stacked(h);
    navigated(h);
    const under = h.press(h.card, BUTTONS.DIR_UP);
    drawsNothing(h);
    const alone = h.press(h.card, BUTTONS.DIR_UP);
    expect([under.defaultPrevented, alone.defaultPrevented]).toEqual([false, false]);
    expect(h.navigation.taken).toEqual([]);
  });

  it("goes up from the top of a stack to the block, and down from it as from any card", () => {
    const h = home({ recents: false });
    const over = stacked(h);
    h.press(over, BUTTONS.DIR_UP);
    h.press(h.button, BUTTONS.DIR_DOWN);
    expect(h.navigation.taken).toEqual([h.button, over]);
  });

  it("goes up past what the focus does not stop at in a stack", () => {
    const h = home({ recents: false });
    stacked(h, false);
    h.press(h.card, BUTTONS.DIR_UP);
    expect(h.navigation.taken).toEqual([h.button]);
  });

  it("does nothing while the block draws nothing, the Home is not free or it stopped", () => {
    const empty = home();
    sized(empty.block, { width: 800, height: 0 });
    empty.press(empty.field, BUTTONS.DIR_DOWN);
    expect(empty.navigation.taken).toEqual([]);
    document.body.replaceChildren();
    const held = home({ free: false });
    held.press(held.field, BUTTONS.DIR_DOWN);
    expect(held.navigation.taken).toEqual([]);
    document.body.replaceChildren();
    const stopped = home();
    stopped.way.stop();
    stopped.press(stopped.field, BUTTONS.DIR_DOWN);
    expect(stopped.navigation.taken).toEqual([]);
  });
});
