// How the plugin's block at the top of the Home lies on the row right under it. A row that, laid
// out without the block, reaches the window's foot keeps its place, and the block lies over the top
// of its art; any other row is pushed down by the block, as by a block of the client's own.
import { HEADER_ROOM, headerRoom } from "./blocks";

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
  /** The row and the sizes the last measure went by; any change asks for a new one. */
  row: Element | undefined;
  seen: string;
}

export const lying = (): Lying => ({ over: false, row: undefined, seen: "" });

/** Asks for a new measure the next time the block is placed. */
export function stale(l: Lying): void {
  l.seen = "";
}

const sizesOf = (root: HTMLElement, height: number) => {
  const view = root.ownerDocument.defaultView;
  return `${view?.innerWidth}x${view?.innerHeight}:${height}`;
};

// Where the element's foot lies with every box that holds it scrolled back to its top.
function footAtRest(el: Element): number {
  let foot = el.getBoundingClientRect().bottom;
  for (let box = el.parentElement; box; box = box.parentElement) foot += box.scrollTop;
  return foot;
}

function reaches(row: Element | undefined): boolean {
  const view = row?.ownerDocument.defaultView;
  return !!row && !!view && Math.ceil(footAtRest(row)) >= view.innerHeight;
}

function overRow(style: CSSStyleDeclaration, height: number): void {
  style.setProperty("top", HEADER_ROOM);
  style.setProperty("margin-bottom", `${-height}px`);
}

function beforeRow(style: CSSStyleDeclaration): void {
  style.removeProperty("top");
  style.removeProperty("margin-bottom");
}

// Over the row the block takes no room of its own: it sits below the header, where the row
// starts, and the area leaves the header's room as if the block were not there.
function lay(root: HTMLElement, p: Placing, over: boolean): void {
  const drawn = p.height > 0;
  if (over) overRow(root.style, p.height);
  else beforeRow(root.style);
  headerRoom(root, drawn && !over);
  p.room(drawn && !over);
}

/** Lays the block on the row under it, measured again once the row or a size changed. */
export function lie(l: Lying, root: HTMLElement, p: Placing): void {
  lay(root, p, l.over);
  const row = p.row();
  const seen = sizesOf(root, p.height);
  if (row === l.row && seen === l.seen) return;
  lay(root, p, true);
  l.over = p.height > 0 && reaches(row);
  l.row = row;
  l.seen = seen;
  lay(root, p, l.over);
}
