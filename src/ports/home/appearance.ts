// How the client draws its own Home cards, for the plugin's to match: their measures and corner
// off the recents row (in the large-art layout, as last read in the usual one for the window's
// size), the card's and its image's classes, and the client's own compatibility mark.
import type { CardAppearance, CardMeasures, Logger } from "@deck-shelves/core";
import { type CompatibilityMark, createCompatibilityMark } from "@open-gaming-tools/steam";
import { isShRoot } from "@shelveslabs/ui";
import { listeners } from "../../client/notices";
import { held, textOf } from "../../client/values";
import { largeArt } from "./blocks";
import { keepMeasures, keptMeasures, sizeOf } from "./card-measures";
import { cardShapes } from "./card-shapes";
import { clientClass } from "./classes";

// The client draws its mark with the page it moved to, a moment after the move.
const MARK_AFTER_MOVE_MS = 1500;

type Marks = Pick<CompatibilityMark, "component" | "read" | "subscribe">;

// One of the client's cards: a link by its role, or by the class the library names.
const CARD = '[role="link"]';
const MIN_WIDTH = 50;
const MIN_HEIGHT = 80;
const MIN_ART = 40;
// A card wider than tall takes less of the window's width than this; a wider box is a banner or the
// row itself.
const WIDEST = 0.22;
// A featured card is at least this many times as wide as a plain one, and about as tall.
const FEATURED = 1.5;
const TALLER = 20;
const SAME = 4;
const AREA = "#deck-shelves-home-root";
// The plugin's own cards carry the client's card class too, wherever they are drawn.
const OWN = `${AREA}, [data-ds-own], [data-sh-plugin], .ds-card`;

// The card's own name, among the names of a library item.
const cardClass = (page: Document | undefined, library: unknown) =>
  clientClass(page, library, ["libraryItem", "LibraryItemBox"], ["LibraryItemBox", "Draggable"]);

const sized = (card: HTMLElement) =>
  card.offsetWidth >= MIN_WIDTH && card.offsetHeight >= MIN_HEIGHT;

// The cards that hold an image and a box of their own, each once: a link inside a card is the
// card's, not another one.
function cardsIn(block: HTMLElement, own: string | undefined): HTMLElement[] {
  const [name] = own?.split(/\s+/) ?? [];
  const selector = [CARD, ...(name ? [`[class~="${name}"]`] : [])].join(", ");
  const found = Array.from(block.querySelectorAll<HTMLElement>(selector)).filter(
    (card) => card.querySelector("img") !== null && sized(card) && !card.closest(OWN),
  );
  return found.filter((card) => !found.some((other) => other !== card && other.contains(card)));
}

// The layout's own sizes, which a focused card's zoom and a theme's tilt leave alone.
const middle = (card: HTMLElement) => {
  const box = card.getBoundingClientRect();
  return box.left + box.width / 2;
};

const artOf = (card: HTMLElement): number | undefined => {
  const height = card.querySelector("img")?.offsetHeight ?? 0;
  return height >= MIN_ART ? height : undefined;
};

function featuredIn(cards: readonly HTMLElement[], plain: HTMLElement): HTMLElement | undefined {
  const fits = (card: HTMLElement) =>
    card.offsetWidth > plain.offsetWidth * FEATURED &&
    card.offsetHeight <= plain.offsetHeight + TALLER;
  return cards.filter(fits).sort((a, b) => b.offsetWidth - a.offsetWidth)[0];
}

function featuredOf(widest: HTMLElement | undefined): Partial<CardMeasures> {
  if (!widest) return {};
  return {
    featuredWidth: widest.offsetWidth,
    featuredHeight: widest.offsetHeight,
    featuredArtHeight: artOf(widest),
  };
}

const tooWide = (card: HTMLElement) => {
  const span = card.ownerDocument.defaultView?.innerWidth ?? 0;
  const isWide = card.offsetWidth - card.offsetHeight > SAME;
  return isWide && span >= 100 && card.offsetWidth / span > WIDEST;
};

// Two plain cards side by side tell the gap between them; two with a wider place between them, or
// in one, are further apart. A card that is not past the one before it starts another row.
function gapOf(plain: readonly HTMLElement[], width: number): number {
  const middles = plain.map(middle);
  const apart = middles.slice(1).map((at, i) => at - (middles[i] ?? 0));
  const beside = apart.filter((distance) => distance > 0);
  return beside.length > 0 ? Math.max(0, Math.round(Math.min(...beside) - width)) : 0;
}

interface Read {
  readonly measures?: CardMeasures;
  /** The cards the measures are of. */
  readonly of: readonly HTMLElement[];
}

function measuresOf(cards: readonly HTMLElement[]): Read {
  const narrowest = Math.min(...cards.map((card) => card.offsetWidth));
  const plain = cards.filter((card) => card.offsetWidth - narrowest <= SAME);
  const [first] = plain;
  if (!first || plain.length < 2 || tooWide(first)) return { of: [] };
  const widest = featuredIn(cards, first);
  const measures = held({
    width: first.offsetWidth,
    height: first.offsetHeight,
    artHeight: artOf(first),
    gap: gapOf(plain, first.offsetWidth),
    ...featuredOf(widest),
  });
  return { measures, of: widest ? [first, widest] : [first] };
}

// The block's cards and their measures. In the client's large-art layout its cards are drawn at
// another size than the usual layout's, which the plugin's cards follow.
function readCards(block: HTMLElement | undefined, own: string | undefined) {
  const near = block && !largeArt(block.ownerDocument) ? cardsIn(block, own) : [];
  return { ...measuresOf(near), first: near[0] };
}

// A theme may round only something inside the card, which leaves the card's own corner square:
// a square corner reads as none, and the core takes the theme's.
function cornerOf(card: HTMLElement | undefined): string | undefined {
  const corner = card && textOf(card.ownerDocument.defaultView?.getComputedStyle(card).borderRadius);
  return corner && Number.parseFloat(corner) > 0 ? corner : undefined;
}

// The classes of an image the client has drawn on its card, which fade the image in as the
// client's and the theme's do; an image still loading may carry only part of them.
const imageClassOf = (card: HTMLElement | undefined) => {
  const image = card?.querySelector("img");
  return image?.complete && image.naturalWidth > 0 ? textOf(image.className) : undefined;
};

const classesOf = (card: string | undefined, image: string | undefined) =>
  card === undefined && image === undefined ? undefined : held({ card, image });

const same = (a: CardAppearance | undefined, b: CardAppearance | undefined) =>
  JSON.stringify(a) === JSON.stringify(b) && a?.compatibilityMark === b?.compatibilityMark;

/** The appearance as the core reads it, and the read of the client's cards that feeds it. */
export function cardAppearance(
  library: unknown,
  log: Logger,
  storage?: Storage,
  marks: Marks = createCompatibilityMark({ pluginRoot: isShRoot }),
) {
  const heard = listeners<void>(log);
  const reshaped = listeners<void>(log);
  const shapes = cardShapes(() => reshaped.tell());
  let current: CardAppearance | undefined;
  let card: string | undefined;
  let image: string | undefined;
  let mark: unknown;
  let looking: ReturnType<typeof setTimeout> | undefined;

  function set(next: CardAppearance): void {
    const full = held({ ...next, compatibilityMark: mark });
    const given = Object.keys(full).length > 0 ? full : undefined;
    if (same(given, current)) return;
    current = given;
    heard.tell();
  }

  const unheard = marks.subscribe(() => {
    mark = marks.component;
    set({ ...current });
  });

  // Measures and image classes a read did not find stay as the read before left them; the corner
  // is a card's on view, and with none the core takes the theme's.
  const kept = (measures: CardMeasures | undefined, first: HTMLElement | undefined) => {
    image = imageClassOf(first) ?? image;
    return held({
      measures: measures ?? current?.measures,
      radius: cornerOf(first),
      classes: classesOf(card, image),
    });
  };

  return {
    member: {
      current: () => current,
      subscribe: (listener: () => void) => heard.add(listener),
    },

    /** Reads the client's cards in the block of its recents row; false when it shows none. */
    read(block: HTMLElement | undefined): boolean {
      card ??= cardClass(block?.ownerDocument, library);
      const { measures, first, of } = readCards(block, card);
      shapes.follow(of);
      const size = sizeOf(block?.ownerDocument.defaultView);
      if (measures) keepMeasures(storage, size, measures);
      const known = current?.measures ? undefined : keptMeasures(storage, size);
      set(kept(measures ?? known, first));
      return measures !== undefined;
    },

    /** Hears the cards last read change shape or leave the page. */
    reshaped: (listener: () => void) => reshaped.add(listener),

    /** Looks for the client's compatibility mark on the page it shows next, until one is found. */
    lookForMark(after = MARK_AFTER_MOVE_MS): void {
      if (mark !== undefined) return;
      clearTimeout(looking);
      if (after === 0) void marks.read();
      else looking = setTimeout(() => void marks.read(), after);
    },

    rest(): void {
      clearTimeout(looking);
    },

    stop(): void {
      clearTimeout(looking);
      shapes.stop();
      unheard();
    },

    /** The client's cards in a block, in the page's order. */
    within(block: HTMLElement): HTMLElement[] {
      card ??= cardClass(block.ownerDocument, library);
      return cardsIn(block, card);
    },
  };
}

export type CardLook = ReturnType<typeof cardAppearance>;
