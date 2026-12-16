// How the plugin's block at the top of the Home lies on the row right under it. A row as tall as
// the client's large art that the block would push past the window's foot keeps its place, the
// block lying over the top of its art and reaching up behind the header; any other is pushed down.
import { headerRoom, largeArt } from "./blocks";
import { ROW } from "./focus";
import { nearestAbove, REACH } from "./top-edge";

export interface Placing {
  /** The height of what the block draws now, 0 for nothing. */
  readonly height: number;
  /** Leaves the header's room to the area, or takes it while the block above leaves it. */
  readonly room: (beneath: boolean) => void;
  /** The row right under the block, as the Home shows it now. */
  readonly row: () => Element | undefined;
}

export interface Lying {
  over: boolean;
  /** How far down the block is moved over the row, from where it starts over it. */
  shift: number;
  /** How far the block's top lies above its content: the header's height, over the row. */
  reach: number;
  /** The row and the sizes the last measure went by; any change asks for a new one. */
  row: Element | undefined;
  seen: string;
}

export const lying = (): Lying => ({ over: false, shift: 0, reach: 0, row: undefined, seen: "" });

/** Asks for a new measure the next time the block is placed. */
export function stale(l: Lying): void {
  l.seen = "";
}

// A shelf of the plugin's as tall as the client's large art: one drawn full page, or the one in the
// recents' place while the Home is laid out with large art, the client's or a theme's.
const LARGE_SHELF = [
  '[data-ds-full-page="true"]',
  '[data-ds-theme-big-art="true"] [data-ds-recents="true"]',
  '[data-ds-slh="1"] [data-ds-recents="true"]',
].join(", ");

// The client's recents row in its large-art layout, or a shelf of the plugin's as tall as it.
function opensWithArt(row: Element | undefined): boolean {
  if (!row) return false;
  return row.matches(LARGE_SHELF) || (!row.matches(ROW) && largeArt(row.ownerDocument));
}

// The row's kind counts too: the client lays the Home out anew when its large art is turned on or
// off, and a shelf can come to be drawn full page.
const sizesOf = (root: HTMLElement, row: Element | undefined, height: number) => {
  const view = root.ownerDocument.defaultView;
  return `${view?.innerWidth}x${view?.innerHeight}:${height}:${opensWithArt(row)}`;
};

// Where an edge of the element lies with every box that holds it scrolled back to its top.
function atRest(el: Element, edge: "top" | "bottom"): number {
  let at = el.getBoundingClientRect()[edge];
  for (let box = el.parentElement; box; box = box.parentElement) at += box.scrollTop;
  return at;
}

function pushedPast(row: Element | undefined): boolean {
  const view = row?.ownerDocument.defaultView;
  return !!row && !!view && Math.floor(atRest(row, "bottom")) > view.innerHeight;
}

function overRow(style: CSSStyleDeclaration, height: number, l: Lying): void {
  style.setProperty("top", `${l.shift}px`);
  style.setProperty("margin-bottom", `${-height}px`);
  style.setProperty(REACH, `${l.reach}px`);
}

function beforeRow(style: CSSStyleDeclaration): void {
  style.removeProperty("top");
  style.removeProperty("margin-bottom");
  style.removeProperty(REACH);
}

// Over the row the block takes no room of its own: the area leaves the header's room as if the
// block were not there.
function lay(root: HTMLElement, p: Placing, l: Lying): void {
  const drawn = p.height > 0;
  if (l.over) overRow(root.style, p.height, l);
  else beforeRow(root.style);
  headerRoom(root, drawn && !l.over);
  p.room(drawn && !l.over);
}

// The header's foot: the lowest of the client's stops above the block, else the block's own top.
function headerFoot(root: HTMLElement, top: number): number {
  const stop = nearestAbove(root);
  return stop ? Math.min(top, Math.round(atRest(stop, "bottom"))) : top;
}

// Pushing the row, the block stands right under the header's room; over it, the block is moved up
// to the window's top and its content starts at the header's foot.
function measure(l: Lying, root: HTMLElement, p: Placing, row: Element | undefined): void {
  l.over = false;
  lay(root, p, l);
  const pushing = root.getBoundingClientRect().top;
  const top = Math.round(atRest(root, "top"));
  if (p.height === 0 || !opensWithArt(row) || !pushedPast(row)) return;
  l.reach = headerFoot(root, top);
  l.over = true;
  l.shift = 0;
  lay(root, p, l);
  l.shift = Math.round(pushing - top - root.getBoundingClientRect().top);
}

/** Lays the block on the row under it, measured again once the row or a size changed. */
export function lie(l: Lying, root: HTMLElement, p: Placing): void {
  lay(root, p, l);
  const row = p.row();
  // The content's room above it makes the block taller; the measure goes by the block without it.
  const seen = sizesOf(root, row, p.height - (l.over ? l.reach : 0));
  if (row === l.row && seen === l.seen) return;
  l.row = row;
  l.seen = seen;
  measure(l, root, p, row);
  lay(root, p, l);
}
