// The pad's way to the block at the top of the Home and back. The navigation passes over the block:
// up from the first row under it and down from above land on it, from it up and down go back, and
// while it draws nothing up from the area goes past it and the blocks the plugin hides.
import type { Logger } from "@deck-shelves/core";
import { nodeOf, stopAbove, take } from "../../client/focus";
import { numberOf } from "../../client/values";
import { guarded, isElement, memberOf } from "../shape";
import { hiddenAround } from "./blocks";
import { CARD, ROW } from "./focus";
import { swallow } from "./overlay";
import { above, nearestAbove } from "./top-edge";

const DIRECTION = "vgp_ondirection";
// A stop of the plugin's own.
const OWN_STOP = ".sh-focusable";
// A place of a row that can hold two widgets, one over the other.
const STACK = ".ds-widget-cell";

export interface TopWayFrom {
  /** The table of button codes. */
  readonly codes: () => unknown;
  /** The Home shows and nothing else has the input. */
  readonly free: () => boolean;
  /** The block of the client's recents row beside the area. */
  readonly recents: () => HTMLElement | undefined;
  /** The recents row's first tile, while the row shows. */
  readonly tile: () => HTMLElement | undefined;
  /** The area's root while it sits on the Home. */
  readonly area: () => HTMLElement | undefined;
}

interface Way {
  readonly from: TopWayFrom;
  readonly block: () => HTMLElement | undefined;
  /** Where the focus came down from, to go back to. */
  back: Element | undefined;
}

type Side = "up" | "down";

const shown = (element: HTMLElement | undefined) =>
  element?.isConnected === true && element.offsetHeight > 0 ? element : undefined;

function sideOf(codes: unknown, event: Event): Side | undefined {
  const button = numberOf(memberOf(memberOf(event, "detail"), "button"));
  if (button === undefined) return undefined;
  if (button === numberOf(memberOf(codes, "DIR_UP"))) return "up";
  return button === numberOf(memberOf(codes, "DIR_DOWN")) ? "down" : undefined;
}

// The first row under the block: the client's recents row while it shows, else the area's first.
const firstRow = (from: TopWayFrom) =>
  shown(from.recents()) ?? from.area()?.querySelector(ROW) ?? undefined;

// Down from the block: the recents' first tile, else the first card of the area's first row.
const firstUnder = (from: TopWayFrom) =>
  from.tile() ?? from.area()?.querySelector(ROW)?.querySelector(CARD) ?? undefined;

// Whether a card the focus stops at lies over this one in its stack: up is then the row's own.
function underAnother(at: Element): boolean {
  const cards = Array.from(at.closest(STACK)?.querySelectorAll(CARD) ?? []);
  const own = cards.findIndex((card) => card.contains(at));
  return cards.slice(0, Math.max(own, 0)).some((card) => nodeOf(card) !== undefined);
}

function fromInside(w: Way, block: HTMLElement, side: Side): Element | undefined {
  if (side === "down") return firstUnder(w.from);
  return w.back?.isConnected ? w.back : nearestAbove(block);
}

function intoBlock(w: Way, block: HTMLElement, side: Side, at: Element): Element | undefined {
  const comes = side === "up" ? firstRow(w.from)?.contains(at) : above(at, block);
  if (!comes) return undefined;
  w.back = side === "down" ? at : undefined;
  return block.querySelector(OWN_STOP) ?? undefined;
}

// Up from the area's first row, with no row of the client's shown above it: to the client's stop
// above, never one of the Home's own box around the area nor one the plugin hides.
function pastBlock(from: TopWayFrom, side: Side, at: Element): Element | undefined {
  const area = from.area();
  if (side !== "up" || !area?.contains(at) || !firstRow(from)?.contains(at)) return undefined;
  return stopAbove(at, (stop) => !stop.contains(area) && !hiddenAround(stop));
}

function target(w: Way, side: Side, at: Element): Element | undefined {
  if (side === "up" && underAnother(at)) return undefined;
  const block = shown(w.block());
  if (!block) return pastBlock(w.from, side, at);
  return block.contains(at) ? fromInside(w, block, side) : intoBlock(w, block, side, at);
}

function wanted(w: Way, event: Event): Element | undefined {
  const side = sideOf(w.from.codes(), event);
  const at = event.target;
  if (!side || !isElement(at) || !w.from.free()) return undefined;
  return target(w, side, at);
}

function moved(w: Way, event: Event): void {
  const to = wanted(w, event);
  if (to && take(to)) swallow(event);
}

/** Hears the pad on the window of the block's page, before anything of the Home does. */
export function topWay(from: TopWayFrom, block: () => HTMLElement | undefined, log: Logger) {
  const w: Way = { from, block, back: undefined };
  let view: Window | undefined;
  const heard = (event: Event) =>
    void guarded(log, "the way to the top of the Home failed", () => moved(w, event));
  const stop = () => {
    view?.removeEventListener(DIRECTION, heard, true);
    view = undefined;
    w.back = undefined;
  };
  return {
    /** Hears on the window of this page, and on no other. */
    follow(page: Document): void {
      const next = page.defaultView ?? undefined;
      if (next === view) return;
      stop();
      next?.addEventListener(DIRECTION, heard, { capture: true, passive: false });
      view = next;
    },
    stop,
  };
}

export type TopWay = ReturnType<typeof topWay>;
