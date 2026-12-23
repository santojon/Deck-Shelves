// Where the block at the top of the Home starts, for the pad and for the header above it: at its
// content, below the room it may reach up into behind the header.

/** On the block's root, how far its top lies above where its content starts. */
export const REACH = "--ds-home-top-reach";
// A stop of the client's.
const CLIENT_STOP = ".Focusable";
// The block is moved by whole pixels on a page laid out in fractions of one, so its content can
// start a little above the header's foot.
const ROUNDING = 2;

const contentTop = (block: HTMLElement) =>
  block.getBoundingClientRect().top + (Number.parseFloat(block.style.getPropertyValue(REACH)) || 0);

/** Whether the element lies wholly above the block's content. */
export const above = (at: Element, block: HTMLElement) =>
  !block.contains(at) && at.getBoundingClientRect().bottom <= contentTop(block) + ROUNDING;

/** The client's stop right above the block: the lowest of those wholly above it. */
export function nearestAbove(block: HTMLElement): Element | undefined {
  const stops = Array.from(block.ownerDocument.querySelectorAll(CLIENT_STOP));
  const bottom = (stop: Element) => stop.getBoundingClientRect().bottom;
  const lower = (low: Element | undefined, stop: Element) =>
    low && bottom(low) >= bottom(stop) ? low : stop;
  return stops.filter((stop) => above(stop, block)).reduce(lower, undefined);
}

const spans = (el: Element, block: DOMRect) => {
  const box = el.getBoundingClientRect();
  return box.left <= block.left && box.right >= block.right;
};

// The header's bar: the box that holds a stop of it across the block's whole width, without
// holding the Home. A column beside the Home has none of its own, even one from the window's top.
function barOf(stop: Element, block: DOMRect, home: Element | null): Element | undefined {
  let at: Element | null = stop;
  while (at && !spans(at, block)) at = at.parentElement;
  return at && !at.contains(home) ? at : undefined;
}

/**
 * The foot of the client's header over the Home: the lowest bar holding a client stop that starts
 * above `start`, where the block begins, and ending above `limit`, where the Home's content
 * starts; none on a Home without one.
 */
export function headerFoot(block: HTMLElement, start: number, limit: number): number | undefined {
  const home = block.parentElement;
  const box = block.getBoundingClientRect();
  const feet = Array.from(block.ownerDocument.querySelectorAll(CLIENT_STOP))
    .filter((stop) => !home?.contains(stop) && stop.getBoundingClientRect().top < start)
    .map((stop) => barOf(stop, box, home)?.getBoundingClientRect().bottom ?? limit + 1)
    .filter((bottom) => bottom <= limit);
  return feet.length ? Math.max(...feet) : undefined;
}
