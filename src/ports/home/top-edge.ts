// Where the block at the top of the Home starts, for the pad and for the header above it: at its
// content, below the room it may reach up into behind the header.

/** On the block's root, how far its top lies above where its content starts. */
export const REACH = "--ds-home-top-reach";
// A stop of the client's.
const CLIENT_STOP = ".Focusable";

const contentTop = (block: HTMLElement) =>
  block.getBoundingClientRect().top + (Number.parseFloat(block.style.getPropertyValue(REACH)) || 0);

/** Whether the element lies wholly above the block's content. */
export const above = (at: Element, block: HTMLElement) =>
  !block.contains(at) && at.getBoundingClientRect().bottom <= contentTop(block);

/** The client's stop right above the block: the lowest of those wholly above it. */
export function nearestAbove(block: HTMLElement): Element | undefined {
  const stops = Array.from(block.ownerDocument.querySelectorAll(CLIENT_STOP));
  const bottom = (stop: Element) => stop.getBoundingClientRect().bottom;
  const lower = (low: Element | undefined, stop: Element) =>
    low && bottom(low) >= bottom(stop) ? low : stop;
  return stops.filter((stop) => above(stop, block)).reduce(lower, undefined);
}

// A stop of the header's spans the block's whole width from above it: a column beside the Home,
// even one starting at the window's top, does not.
function overBlock(stop: Element, block: DOMRect, start: number): boolean {
  const box = stop.getBoundingClientRect();
  return box.top < start && box.left <= block.left && box.right >= block.right;
}

/**
 * The foot of the client's header over the Home: the lowest of the client's stops outside the
 * Home's box that span the block from above `start`, where it begins, and end above `limit`,
 * where the Home's content starts; none on a Home without one.
 */
export function headerFoot(block: HTMLElement, start: number, limit: number): number | undefined {
  const home = block.parentElement;
  const box = block.getBoundingClientRect();
  const feet = Array.from(block.ownerDocument.querySelectorAll(CLIENT_STOP))
    .filter((stop) => !home?.contains(stop) && overBlock(stop, box, start))
    .map((stop) => stop.getBoundingClientRect().bottom)
    .filter((bottom) => bottom <= limit);
  return feet.length ? Math.max(...feet) : undefined;
}
