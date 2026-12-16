// How the plugin's block at the top of the Home lies on the row right under it: over the top of
// a row as tall as the large art, or over the label of any other, when pushing either would take it
// past the window's foot; a row that fits stands as far from it as from the header without it.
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
  /** The first card of that row. */
  readonly cards: () => Element | undefined;
}

export interface Lying {
  over: boolean;
  /** How far down the block is moved over the row, from where it starts over it. */
  shift: number;
  /** How far the block's top lies above its content: the header's height, over the row. */
  reach: number;
  /** In the layout, how far the row under it is moved down from the block's foot, up below 0. */
  pull: number;
  /** The block's layer, over those of the block right under it. */
  z: number;
  /** The row and the sizes the last measure went by; any change asks for a new one. */
  row: Element | undefined;
  seen: string;
}

const LAYER = 1;

export const lying = (): Lying => ({
  over: false,
  shift: 0,
  reach: 0,
  pull: 0,
  z: LAYER,
  row: undefined,
  seen: "",
});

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

function inRow(style: CSSStyleDeclaration, l: Lying): void {
  style.removeProperty("top");
  style.removeProperty(REACH);
  if (l.pull) style.setProperty("margin-bottom", `${l.pull}px`);
  else style.removeProperty("margin-bottom");
}

// Over the row the block takes no room of its own: the area leaves the header's room as if the
// block were not there.
function lay(root: HTMLElement, p: Placing, l: Lying): void {
  const drawn = p.height > 0;
  if (l.over) overRow(root.style, p.height, l);
  else inRow(root.style, l);
  root.style.zIndex = `${l.z}`;
  headerRoom(root, drawn && !l.over);
  p.room(drawn && !l.over);
}

// The header's foot: the lowest of the client's stops above the block, else the block's own top.
function headerFoot(root: HTMLElement, top: number): number {
  const stop = nearestAbove(root);
  return stop ? Math.min(top, Math.round(atRest(stop, "bottom"))) : top;
}

const topOf = (el: Element | undefined) => (el ? atRest(el, "top") : undefined);

/** Where the row and its first card start while the block takes no room. */
interface Alone {
  readonly row: number;
  readonly cards: number | undefined;
}

function alone(l: Lying, root: HTMLElement, p: Placing, row: Element): Alone {
  l.over = true;
  lay(root, p, l);
  const tops = { row: atRest(row, "top"), cards: topOf(p.cards()) };
  l.over = false;
  lay(root, p, l);
  return tops;
}

// Pushing the row, the block stands right under the header's room; over it, the block is moved up
// to the window's top and its content starts at the header's foot.
function overArt(l: Lying, root: HTMLElement, p: Placing): void {
  const pushing = root.getBoundingClientRect().top;
  const top = Math.round(atRest(root, "top"));
  l.reach = headerFoot(root, top);
  l.over = true;
  lay(root, p, l);
  l.shift = Math.round(pushing - top - root.getBoundingClientRect().top);
}

// The layer of an element that has one, which holds the layers inside it.
function layerOf(el: Element): number | undefined {
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  const z = Number.parseInt(style?.zIndex ?? "", 10);
  return style && style.position !== "static" && Number.isFinite(z) ? z : undefined;
}

function highest(el: Element): number {
  return layerOf(el) ?? Math.max(0, ...Array.from(el.children, highest));
}

// The block beside the block above that holds the row: the recents' or the area.
function besideOf(root: HTMLElement, row: Element): Element {
  let at = row;
  while (at.parentElement && at.parentElement !== root.parentElement) at = at.parentElement;
  return at;
}

// The cards stay whole: the row comes up only until they start at the block's foot, or where they
// start without the block, whichever is lower. The label goes under the block.
function overLabel(l: Lying, root: HTMLElement, p: Placing, row: Element, before: Alone): void {
  const cards = topOf(p.cards());
  if (cards === undefined || before.cards === undefined) return;
  l.pull = Math.round(Math.max(atRest(root, "bottom"), before.cards) - cards);
  l.z = Math.max(LAYER, highest(besideOf(root, row)) + 1);
}

// The client's row keeps room for the header above its label; under the block only the part of it
// seen below the header stays.
function spaced(l: Lying, root: HTMLElement, row: Element, before: Alone): void {
  const stop = nearestAbove(root);
  if (!stop) return;
  const fromHeader = before.row - atRest(stop, "bottom");
  l.pull = Math.round(fromHeader - (atRest(row, "top") - atRest(root, "bottom")));
}

function measure(l: Lying, root: HTMLElement, p: Placing, row: Element | undefined): void {
  Object.assign(l, { over: false, shift: 0, reach: 0, pull: 0, z: LAYER });
  if (p.height === 0 || !row) return;
  const before = alone(l, root, p, row);
  if (!pushedPast(row)) spaced(l, root, row, before);
  else if (opensWithArt(row)) overArt(l, root, p);
  else overLabel(l, root, p, row, before);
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
