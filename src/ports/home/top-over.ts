// How the plugin's block at the top of the Home lies on the row right under it. A row the block
// would push past the window's foot keeps its place, and the block lies over the top of its art;
// any other row is pushed down by the block, as by a block of the client's own.
import { headerRoom } from "./blocks";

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
  /** How far down the block is moved over the row, to stand where it stands pushing it. */
  shift: number;
  /** The row and the sizes the last measure went by; any change asks for a new one. */
  row: Element | undefined;
  seen: string;
}

export const lying = (): Lying => ({ over: false, shift: 0, row: undefined, seen: "" });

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

function pushedPast(row: Element | undefined): boolean {
  const view = row?.ownerDocument.defaultView;
  return !!row && !!view && Math.floor(footAtRest(row)) > view.innerHeight;
}

function overRow(style: CSSStyleDeclaration, height: number, shift: number): void {
  style.setProperty("top", `${shift}px`);
  style.setProperty("margin-bottom", `${-height}px`);
}

function beforeRow(style: CSSStyleDeclaration): void {
  style.removeProperty("top");
  style.removeProperty("margin-bottom");
}

// Over the row the block takes no room of its own: the area leaves the header's room as if the
// block were not there, and the block is moved down to where it stands when it pushes the row.
function lay(root: HTMLElement, p: Placing, l: Lying): void {
  const drawn = p.height > 0;
  if (l.over) overRow(root.style, p.height, l.shift);
  else beforeRow(root.style);
  headerRoom(root, drawn && !l.over);
  p.room(drawn && !l.over);
}

function measure(l: Lying, root: HTMLElement, p: Placing, row: Element | undefined): void {
  l.over = false;
  lay(root, p, l);
  const pushing = root.getBoundingClientRect().top;
  if (p.height === 0 || !pushedPast(row)) return;
  l.over = true;
  l.shift = 0;
  lay(root, p, l);
  l.shift = Math.round(pushing - root.getBoundingClientRect().top);
}

/** Lays the block on the row under it, measured again once the row or a size changed. */
export function lie(l: Lying, root: HTMLElement, p: Placing): void {
  lay(root, p, l);
  const row = p.row();
  const seen = sizesOf(root, p.height);
  if (row === l.row && seen === l.seen) return;
  l.row = row;
  l.seen = seen;
  measure(l, root, p, row);
  lay(root, p, l);
}
