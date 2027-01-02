// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cardAppearance } from "../../ports/home/appearance";
import { clientCard, type FakeHome, fakeHome, sized } from "./fake-home";
import { quietLog } from "./fake-loader";

const CARD = { width: 134, height: 201, art: 201 };
const CARD_SIZE = { width: 134, height: 201, artHeight: 201, gap: 12 };

let open: FakeHome[] = [];
afterEach(() => {
  for (const home of open) home.close();
  open = [];
});

/** A recents row with the client's cards at the given boxes, left to right. */
function row(...boxes: Parameters<typeof clientCard>[1][]) {
  const home = fakeHome();
  open.push(home);
  const cards = boxes.map((box) => clientCard(home.page, box));
  home.grid.append(...cards);
  return { home, cards, block: home.recents };
}

const pair = () => row({ ...CARD, left: 0 }, { ...CARD, left: 146 });

// The card's class, once the page's stylesheet names it.
const CARD_CLASS = "_8yMpZzQWXLQ-";

function withCardSheet(page: Document) {
  const sheet = page.head.appendChild(page.createElement("style"));
  sheet.append(`.${CARD_CLASS} {} .E6FHi-jyiIw- {}`);
}

describe("the look of the client's own cards", () => {
  it("has a card's measures, its art's height and the gap between two cards", () => {
    const look = cardAppearance(undefined, quietLog);
    expect(look.read(pair().block)).toBe(true);
    expect(look.member.current()?.measures).toEqual(CARD_SIZE);
  });

  it("reads the layout's own sizes, whatever a focused card's zoom shows", () => {
    const { block, cards } = pair();
    (cards[0] as HTMLElement).getBoundingClientRect = () => new DOMRect(-7, -10, 148, 221);
    const look = cardAppearance(undefined, quietLog);
    look.read(block);
    expect(look.member.current()?.measures).toMatchObject({ width: 134, height: 201, gap: 12 });
  });

  it("has the featured card's measures when the row shows a wider one of the same height", () => {
    const { block } = row(
      { width: 430, height: 201, art: 201, left: 0 },
      { ...CARD, left: 442 },
      { ...CARD, left: 588 },
      { width: 900, height: 420, art: 420, left: 734 },
    );
    const look = cardAppearance(undefined, quietLog);
    look.read(block);
    expect(look.member.current()?.measures).toEqual({
      width: 134,
      height: 201,
      artHeight: 201,
      gap: 12,
      featuredWidth: 430,
      featuredHeight: 201,
      featuredArtHeight: 201,
    });
  });

  it("leaves out the art's height of a card whose image has no height to speak of", () => {
    const { block } = row({ ...CARD, art: 12, left: 0 }, { ...CARD, left: 146 });
    const look = cardAppearance(undefined, quietLog);
    look.read(block);
    expect(look.member.current()?.measures).toEqual({ width: 134, height: 201, gap: 12 });
  });

  it("has a square card's measures on the Deck's window, the rooms between cards all the same", () => {
    const square = { width: 201, height: 201, art: 201 };
    // The first card turned square too, in the room of the wide one it was.
    const { block, home } = row(
      { ...square, left: 0 },
      { ...square, left: 442 },
      { ...square, left: 655 },
    );
    Object.assign(home.view, { innerWidth: 854, innerHeight: 534 });
    const look = cardAppearance(undefined, quietLog);
    expect(look.read(block)).toBe(true);
    expect(look.member.current()?.measures).toEqual({ ...CARD_SIZE, width: 201 });
  });

  it("has the gap of a row's own cards when the block shows another row under it", () => {
    const { block } = row(
      { ...CARD, left: 0 },
      { ...CARD, left: 146 },
      { ...CARD, left: 0 },
      { ...CARD, left: 146 },
    );
    const look = cardAppearance(undefined, quietLog);
    look.read(block);
    expect(look.member.current()?.measures).toEqual(CARD_SIZE);
  });

  it("takes a link inside a card for the card's own", () => {
    const { home, cards, block } = pair();
    for (const card of cards) {
      const link = sized(home.page.createElement("div"), { width: 100, height: 150 });
      link.setAttribute("role", "link");
      link.append(card.querySelector("img") as HTMLElement);
      card.append(link);
    }
    const look = cardAppearance(undefined, quietLog);
    look.read(block);
    expect(look.member.current()?.measures?.width).toBe(134);
  });

  it.each([
    ["one card alone", [{ ...CARD, left: 0 }]],
    [
      "boxes too small to be cards",
      [
        { width: 40, height: 40, art: 40 },
        { width: 40, height: 40, art: 40 },
      ],
    ],
    [
      "boxes too wide to be cards",
      [
        { width: 400, height: 201, art: 201 },
        { width: 400, height: 201, art: 201 },
      ],
    ],
  ])("has no measures for %s", (_, boxes) => {
    const look = cardAppearance(undefined, quietLog);
    expect(look.read(row(...boxes).block)).toBe(false);
    expect(look.member.current()?.measures).toBeUndefined();
  });

  it("keeps the measures it had when a later read finds no card", () => {
    const look = cardAppearance(undefined, quietLog);
    const { block, home } = pair();
    look.read(block);
    home.grid.replaceChildren();
    expect(look.read(block)).toBe(false);
    expect(look.read(undefined)).toBe(false);
    expect(look.member.current()?.measures?.width).toBe(134);
  });

  it("has the corner the client gives its cards, and none for a square one", () => {
    const { block, cards } = pair();
    for (const card of cards) card.style.borderRadius = "6px";
    const look = cardAppearance(undefined, quietLog);
    look.read(block);
    expect(look.member.current()?.radius).toBe("6px");
    for (const card of cards) card.style.borderRadius = "0px";
    look.read(block);
    expect(look.member.current()?.radius).toBeUndefined();
  });

  it("has no corner once no card of the client's is on view", () => {
    const { block, cards, home } = pair();
    for (const card of cards) card.style.borderRadius = "6px";
    const look = cardAppearance(undefined, quietLog);
    look.read(block);
    home.grid.replaceChildren();
    look.read(block);
    expect(look.member.current()?.radius).toBeUndefined();
    expect(look.member.current()?.measures?.width).toBe(134);
  });

  it("has the class the client names for a card", () => {
    const { block, cards, home } = pair();
    withCardSheet(home.page);
    for (const card of cards) {
      card.removeAttribute("role");
      card.className = `${CARD_CLASS} x9z`;
    }
    const look = cardAppearance(undefined, quietLog);
    expect(look.read(block)).toBe(true);
    expect(look.member.current()?.classes).toEqual({ card: CARD_CLASS });
  });

  it("has the class the loader's library names for a card, while the page names none", () => {
    const tables = [{ Other: "zz" }, { LibraryItemBox: "x1a", Draggable: "x2b" }];
    const library = { findClassModule: (has: (table: unknown) => boolean) => tables.find(has) };
    const { block, cards } = pair();
    for (const card of cards) {
      card.removeAttribute("role");
      card.className = "x1a x9z";
    }
    const look = cardAppearance(library, quietLog);
    expect(look.read(block)).toBe(true);
    expect(look.member.current()?.classes).toEqual({ card: "x1a" });
  });

  it("has the classes of an image the client has drawn on its card, and keeps them", () => {
    const { block, cards } = pair();
    const image = cards[0]?.querySelector("img") as HTMLImageElement;
    image.className = "i1 i2";
    const look = cardAppearance(undefined, quietLog);
    look.read(block);
    expect(look.member.current()?.classes).toBeUndefined();

    Object.defineProperty(image, "complete", { value: true });
    Object.defineProperty(image, "naturalWidth", { value: 600 });
    look.read(block);
    expect(look.member.current()?.classes).toEqual({ image: "i1 i2" });
    look.read(undefined);
    expect(look.member.current()?.classes).toEqual({ image: "i1 i2" });
  });

  it("has only the class where the Home shows no card, and nothing without either", () => {
    const { block, home } = row();
    withCardSheet(home.page);
    const named = cardAppearance(undefined, quietLog);
    named.read(block);
    expect(named.member.current()).toEqual({ classes: { card: CARD_CLASS } });

    const look = cardAppearance(undefined, quietLog);
    look.read(undefined);
    expect(look.member.current()).toBeUndefined();
  });

  it("tells its listeners when what it read is another, and only then", () => {
    const look = cardAppearance(undefined, quietLog);
    const told = vi.fn();
    const stop = look.member.subscribe(told);
    const { block, cards } = pair();
    look.read(block);
    look.read(block);
    expect(told).toHaveBeenCalledTimes(1);
    for (const card of cards) sized(card, { width: 160, height: 240, left: 0 });
    look.read(block);
    expect(told).toHaveBeenCalledTimes(2);
    stop();
    for (const card of cards) sized(card, { ...CARD, left: 0 });
    look.read(block);
    expect(told).toHaveBeenCalledTimes(2);
  });
  describe("in the client's large-art layout", () => {
    // The client draws its cards there at another size than in its usual layout.
    it("reads none of the client's cards", () => {
      const { home, block } = pair();
      home.box.classList.add("BigArtMode");
      const look = cardAppearance(undefined, quietLog);
      expect(look.read(block)).toBe(false);
      expect(look.member.current()?.measures).toBeUndefined();
    });

    it("reads none around the area either", () => {
      const home = fakeHome();
      open.push(home);
      home.box.classList.add("BigArtMode");
      const strip = home.page.createElement("div");
      strip.append(
        clientCard(home.page, { ...CARD, left: 0 }),
        clientCard(home.page, { ...CARD, left: 134 }),
      );
      home.box.append(strip);
      const look = cardAppearance(undefined, quietLog);
      expect(look.read(home.recents)).toBe(false);
      expect(look.member.current()?.measures).toBeUndefined();
    });
  });

  it("leaves the plugin's own cards out, in the recents row too", () => {
    const home = fakeHome();
    open.push(home);
    const own = (left: number) => {
      const card = clientCard(home.page, { ...CARD, left });
      card.classList.add("ds-card");
      return card;
    };
    home.grid.append(own(0), own(146));
    const look = cardAppearance(undefined, quietLog);
    expect(look.read(home.recents)).toBe(false);
    expect(look.member.current()?.measures).toBeUndefined();
  });

  describe("from one start to the next", () => {
    // A Home that shows no card of the client's, in a window of the given size.
    function bare(width = 854, height = 534) {
      const home = fakeHome();
      open.push(home);
      Object.assign(home.view, { innerWidth: width, innerHeight: height, devicePixelRatio: 1.5 });
      return home.recents;
    }

    it("has the measures last read in a window of the same size", () => {
      const storage = new Map<string, string>();
      const store = {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => void storage.set(key, value),
      } as Storage;
      const first = cardAppearance(undefined, quietLog, store);
      const { home, block } = pair();
      Object.assign(home.view, { innerWidth: 854, innerHeight: 534, devicePixelRatio: 1.5 });
      first.read(block);
      const next = cardAppearance(undefined, quietLog, store);
      expect(next.read(bare())).toBe(false);
      expect(next.member.current()?.measures).toMatchObject({ width: 134, height: 201, gap: 12 });
      const other = cardAppearance(undefined, quietLog, store);
      other.read(bare(1280, 800));
      expect(other.member.current()?.measures).toBeUndefined();
    });

    it("reads the 3.4 line's record of them for the window, and never writes it", () => {
      const earlier = JSON.stringify({
        v: 3,
        entries: [
          { fp: { vw: 1280, vh: 800, dpr: 1.5 }, dims: { width: 99, height: 150, gap: 9 } },
          {
            fp: { vw: 854, vh: 534, dpr: 1.5 },
            dims: { width: 114, height: 171, gap: 10, imgHeight: 171, featuredWidth: 374 },
          },
        ],
      });
      const setItem = vi.fn();
      const store = { getItem: (key: string) => (key === "ds-cardsize" ? earlier : null), setItem };
      const look = cardAppearance(undefined, quietLog, store as unknown as Storage);
      look.read(bare());
      expect(look.member.current()?.measures).toEqual({
        width: 114,
        height: 171,
        gap: 10,
        artHeight: 171,
        featuredWidth: 374,
      });
      expect(setItem).not.toHaveBeenCalled();
    });
  });

  it("gives the client's compatibility mark once the page it moved to shows one, and none before", async () => {
    vi.useFakeTimers();
    const told: (() => void)[] = [];
    const ClientMark = () => null;
    const marks = {
      component: undefined as typeof ClientMark | undefined,
      read: vi.fn(async () => {
        marks.component = ClientMark;
        for (const listener of told) listener();
        return { found: true, reads: 1, records: 1, durationMs: 0 };
      }),
      subscribe: (listener: () => void) => {
        told.push(listener);
        return () => told.splice(told.indexOf(listener), 1);
      },
    };
    const look = cardAppearance(undefined, quietLog, undefined, marks);
    const heard = vi.fn();
    look.member.subscribe(heard);
    look.read(pair().block);
    look.lookForMark();
    look.lookForMark();
    await vi.advanceTimersByTimeAsync(1499);
    expect(marks.read).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(marks.read).toHaveBeenCalledTimes(1);
    expect(look.member.current()?.compatibilityMark).toBe(ClientMark);
    expect(look.member.current()?.measures?.width).toBe(134);
    expect(heard).toHaveBeenCalledTimes(2);

    look.lookForMark();
    await vi.advanceTimersByTimeAsync(2000);
    expect(marks.read).toHaveBeenCalledTimes(1);
    look.read(pair().block);
    expect(heard).toHaveBeenCalledTimes(2);
    look.stop();
    expect(told).toHaveLength(0);
    vi.useRealTimers();
  });

  it("reads for the mark at once when asked to, and drops a pending read on rest", async () => {
    vi.useFakeTimers();
    const marks = {
      component: undefined,
      read: vi.fn(async () => ({ found: false, reads: 1, records: 0, durationMs: 0 })),
      subscribe: () => () => {},
    };
    const look = cardAppearance(undefined, quietLog, undefined, marks);
    look.lookForMark(0);
    expect(marks.read).toHaveBeenCalledTimes(1);
    look.lookForMark();
    look.rest();
    await vi.advanceTimersByTimeAsync(2000);
    expect(marks.read).toHaveBeenCalledTimes(1);
    expect(look.member.current()?.compatibilityMark).toBeUndefined();
    vi.useRealTimers();
  });
});
