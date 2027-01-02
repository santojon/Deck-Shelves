// How the plugin's block at the top of the Home lies on the row right under it: over the top of
// a row as tall as the large art, or over the label of any other, when pushing either would take it
// past the window's foot; a row that fits stands as far from it as from the header without it.
import { largeArt } from "./blocks";
import { ROW } from "./focus";
import { headerFoot, REACH } from "./top-edge";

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
  /** How far the block's top lies above its content: the header's height. */
  reach: number;
  /** The block's height with that room, as the content draws it. */
  tall: number;
  /** In the layout, how far the block is moved up so that its top is the window's. */
  lift: number;
  /** In the layout, how far the row under it is moved down from the block's foot, up below 0. */
  pull: number;
  /** The block's layer, over those of the block right under it. */
  z: number;
  /** The row and the sizes the last measure went by; any change asks for a new one. */
  row: Element | undefined;
  seen: string;
  /** How many more placings may measure again while the header is not drawn. */
  tries: number;
}

const LAYER = 1;
const TRIES = 8;

export const lying = (): Lying => ({
  over: false,
  shift: 0,
  reach: 0,
  tall: 0,
  lift: 0,
  pull: 0,
  z: LAYER,
  row: undefined,
  seen: "",
  tries: TRIES,
});

/** Asks for a new measure the next time the block is placed. */
export function stale(l: Lying): void {
  l.seen = "";
  l.tries = TRIES;
}

// A shelf of the plugin's as tall as the client's large art: one drawn full page, or the one in the
// recents' place while the Home is laid out with large art, the client's or a theme's.
const LARGE_SHELF = [
  '[data-ds-full-page="true"]',
  '[data-ds-theme-big-art="true"] [data-ds-recents="true"]',
  '[data-ds-slh="1"] [data-ds-recents="true"]',
  '[data-ds-theme-hero-fullscreen="true"] [data-ds-recents="true"]',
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

const pixels = (style: CSSStyleDeclaration, name: string, value: number) => {
  if (value) style.setProperty(name, `${value}px`);
  else style.removeProperty(name);
};

function overRow(style: CSSStyleDeclaration, height: number, l: Lying): void {
  style.setProperty("top", `${l.shift}px`);
  style.removeProperty("margin-top");
  style.setProperty("margin-bottom", `${-height}px`);
}

function inRow(style: CSSStyleDeclaration, l: Lying): void {
  style.removeProperty("top");
  pixels(style, "margin-top", -l.lift);
  pixels(style, "margin-bottom", l.pull);
}

// Over the row the block takes no room of its own: the area leaves the header's room as if the
// block were not there. Its ground reaches up behind the header, its content starting below it.
function lay(root: HTMLElement, p: Placing, l: Lying): void {
  const drawn = p.height > 0;
  if (l.over) overRow(root.style, l.tall, l);
  else inRow(root.style, l);
  pixels(root.style, REACH, l.reach);
  root.style.zIndex = `${l.z}`;
  p.room(drawn && !l.over);
}

// The content decides how much taller the room above it makes the block, so it is read.
function reachUp(l: Lying, root: HTMLElement, reach: number): void {
  l.reach = reach;
  pixels(root.style, REACH, reach);
  l.tall = root.offsetHeight;
}

const topOf = (el: Element | undefined) => (el ? atRest(el, "top") : undefined);

/** Where the block, the row and its first card start while the block takes no room. */
interface Alone {
  readonly block: number;
  readonly row: number;
  readonly cards: number | undefined;
}

function alone(l: Lying, root: HTMLElement, p: Placing, row: Element): Alone {
  reachUp(l, root, 0);
  l.over = true;
  lay(root, p, l);
  const cards = topOf(p.cards());
  const tops = { block: atRest(root, "top"), row: atRest(row, "top"), cards };
  l.over = false;
  return tops;
}

// In the layout the block goes up to the window's top, its content below the header's foot.
function underHeader(l: Lying, root: HTMLElement, before: Alone): number | undefined {
  const foot = headerFoot(root, before.block, before.cards ?? before.row);
  if (foot === undefined) return undefined;
  reachUp(l, root, Math.round(foot));
  l.lift = Math.round(before.block);
  return foot;
}

// Over the row, the block is moved up as far as it was in the layout.
function overArt(l: Lying, root: HTMLElement, p: Placing): void {
  const top = root.getBoundingClientRect().top;
  l.over = true;
  lay(root, p, l);
  l.shift = Math.round(top - root.getBoundingClientRect().top);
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

type Foot = number | undefined;

// The client's row keeps room for the header above its label; under the block only the part of it
// seen below the header stays.
function spaced(l: Lying, root: HTMLElement, row: Element, foot: Foot, before: Alone): void {
  if (foot === undefined) return;
  const fromHeader = before.row - foot;
  l.pull = Math.round(fromHeader - (atRest(row, "top") - atRest(root, "bottom")));
}

// Whether the measure holds: not while the header is still to be drawn.
function measure(l: Lying, root: HTMLElement, p: Placing, row: Element | undefined): boolean {
  Object.assign(l, { over: false, shift: 0, reach: 0, lift: 0, pull: 0, z: LAYER });
  if (p.height === 0 || !row) return true;
  const before = alone(l, root, p, row);
  const foot = underHeader(l, root, before);
  lay(root, p, l);
  if (!pushedPast(row)) spaced(l, root, row, foot, before);
  else if (opensWithArt(row)) overArt(l, root, p);
  else overLabel(l, root, p, row, before);
  return foot !== undefined;
}

/** Lays the block on the row under it, measured again once the row or a size changed. */
export function lie(l: Lying, root: HTMLElement, p: Placing): void {
  lay(root, p, l);
  const row = p.row();
  if (row === l.row && sizesOf(root, row, p.height) === l.seen) return;
  if (l.seen) l.tries = TRIES;
  l.row = row;
  const holds = measure(l, root, p, row);
  lay(root, p, l);
  // The block's height as the measure left it, the room above its content included.
  l.seen = settled(l, holds) ? sizesOf(root, row, root.offsetHeight) : "";
}

// Without the header the next placings measure again, a few at most: then only a change of size
// or of row does, or the Home coming back.
function settled(l: Lying, holds: boolean): boolean {
  if (holds) return true;
  l.tries -= 1;
  return l.tries <= 0;
}
