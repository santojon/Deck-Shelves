// The pad's way to the block at the top of the Home and back. The block sits beside the client's
// Home, outside its navigation, so the client's own moves pass over it: up from the first row under
// the block and down from what lies above it land on it; from it, up goes back above and down to
// the first row under it.
import type { Logger } from "@deck-shelves/core";
import { take } from "../../client/focus";
import { numberOf } from "../../client/values";
import { guarded, isObject, memberOf } from "../shape";
import { CARD, ROW } from "./focus";
import { swallow } from "./overlay";

const DIRECTION = "vgp_ondirection";
// A stop of the plugin's own, and one of the client's.
const OWN_STOP = ".sh-focusable";
const CLIENT_STOP = ".Focusable";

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

// Not `instanceof`: the Home's elements belong to another window.
const isElement = (value: unknown): value is Element =>
  isObject(value) && memberOf(value, "nodeType") === 1;

const shown = (element: HTMLElement | undefined) =>
  element?.isConnected === true && element.offsetHeight > 0 ? element : undefined;

function sideOf(codes: unknown, event: Event): Side | undefined {
  const button = numberOf(memberOf(memberOf(event, "detail"), "button"));
  if (button === undefined) return undefined;
  if (button === numberOf(memberOf(codes, "DIR_UP"))) return "up";
  return button === numberOf(memberOf(codes, "DIR_DOWN")) ? "down" : undefined;
}

const above = (at: Element, block: HTMLElement) =>
  !block.contains(at) && at.getBoundingClientRect().bottom <= block.getBoundingClientRect().top;

// The client's stop right above the block: the lowest of those wholly above it.
function nearestAbove(block: HTMLElement): Element | undefined {
  const stops = Array.from(block.ownerDocument.querySelectorAll(CLIENT_STOP));
  const bottom = (stop: Element) => stop.getBoundingClientRect().bottom;
  const lower = (low: Element | undefined, stop: Element) =>
    low && bottom(low) >= bottom(stop) ? low : stop;
  return stops.filter((stop) => above(stop, block)).reduce(lower, undefined);
}

// The first row under the block: the client's recents row while it shows, else the area's first.
const firstRow = (from: TopWayFrom) =>
  shown(from.recents()) ?? from.area()?.querySelector(ROW) ?? undefined;

// Down from the block: the recents' first tile, else the first card of the area's first row.
const firstUnder = (from: TopWayFrom) =>
  from.tile() ?? from.area()?.querySelector(ROW)?.querySelector(CARD) ?? undefined;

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

function wanted(w: Way, event: Event): Element | undefined {
  const side = sideOf(w.from.codes(), event);
  const block = shown(w.block());
  const at = event.target;
  if (!side || !block || !isElement(at) || !w.from.free()) return undefined;
  return block.contains(at) ? fromInside(w, block, side) : intoBlock(w, block, side, at);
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
