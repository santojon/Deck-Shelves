// The plugin's block at the top of the Home: a root of its own right before the client's recents
// row, never inside, so it stays when the recents are hidden. It is on the Home while the area is,
// on a layer above the art of the rows under it, which reaches up past their own tops.
import type { Logger } from "@deck-shelves/core";
import { guarded } from "../shape";
import { drawer } from "./area";
import { OWN_BLOCK } from "./blocks";
import { toTop } from "./place";
import { ownRootIn, portalIn } from "./reserve";
import { alone, homeRoot } from "./roots";
import { type Lying, lie, lying, type Placing, stale } from "./top-over";
import { type TopWayFrom, topWay } from "./top-way";

const TOP_ID = "deck-shelves-home-top";
const REFUSED = "The Home did not take the plugin's block.";

export interface TopOptions {
  /** The loader's router hook, which draws a component in the client's own tree. */
  readonly routerHook: unknown;
  /** The loader's UI library, which gives the client's `createRoot`. */
  readonly library: unknown;
  readonly content: () => unknown;
  readonly failed: (detail: string) => void;
  /** Asks the area to look at the Home again: the block was marked ready or changed its size. */
  readonly changed: () => void;
  /** What the pad's way to the block and back goes by. */
  readonly way: TopWayFrom;
}

interface Top {
  readonly o: TopOptions;
  readonly log: Logger;
  readonly draws: ReturnType<typeof drawer>;
  readonly way: ReturnType<typeof topWay>;
  root: HTMLElement | undefined;
  shown: boolean;
  ended: boolean;
  placed: boolean;
  lying: Lying;
  /** Hears the sizes of the block and of the row under it, on the window of their page. */
  sizes: ResizeObserver | undefined;
  heardIn: Document | undefined;
  heardRow: Element | undefined;
}

// The block is the top of the Home: whatever brings the focus into it, the page rests at its top.
function rootFor(page: Document): HTMLElement {
  const root = homeRoot(page, TOP_ID);
  root.setAttribute(OWN_BLOCK, "top");
  root.addEventListener("focusin", () => toTop(root));
  return root;
}

// The block's content comes and goes on its own, as the core draws it, and the row under it
// changes size with the client's layout: either asks to place the block again.
function hearSizes(t: Top, root: HTMLElement): void {
  const page = root.ownerDocument;
  if (t.heardIn === page) return;
  t.sizes?.disconnect();
  const Sizes = page.defaultView?.ResizeObserver;
  t.sizes = Sizes ? new Sizes(() => resized(t)) : undefined;
  t.sizes?.observe(root);
  t.heardIn = page;
  t.heardRow = undefined;
}

function resized(t: Top): void {
  stale(t.lying);
  t.o.changed();
}

function hearRow(t: Top, row: Element | undefined): void {
  if (row === t.heardRow) return;
  if (t.heardRow) t.sizes?.unobserve(t.heardRow);
  if (row) t.sizes?.observe(row);
  t.heardRow = row;
}

const sitsBefore = (root: HTMLElement, next: HTMLElement) =>
  root.parentElement === next.parentElement && root.nextSibling === next;

function put(t: Top, root: HTMLElement, next: HTMLElement): void {
  if (sitsBefore(root, next)) return;
  const done = guarded(t.log, "the block was not put at the top of the Home", () => {
    next.parentElement?.insertBefore(root, next);
    return true;
  });
  if (!done) t.draws.fail(REFUSED);
}

function place(t: Top, next: HTMLElement, p: Placing): void {
  if (!t.shown || t.ended) {
    p.room(false);
    return;
  }
  const root = t.root ?? rootFor(next.ownerDocument);
  t.root = root;
  alone(next.ownerDocument, root);
  put(t, root, next);
  hearSizes(t, root);
  lie(t.lying, root, p);
  hearRow(t, t.lying.row);
  t.way.follow(root.ownerDocument);
  if (!t.placed) t.draws.into(root);
  t.placed = true;
}

function leave(t: Top): void {
  t.placed = false;
  t.lying = lying();
  hearRow(t, undefined);
  t.way.stop();
  t.draws.into(undefined);
  t.root?.remove();
}

function remove(t: Top): void {
  if (t.ended) return;
  t.ended = true;
  t.sizes?.disconnect();
  t.way.stop();
  t.draws.stop();
  t.root?.remove();
}

/** The block at the top of the Home, from the core's mount to its removal. */
export function topBlock(o: TopOptions, log: Logger) {
  // A block that failed ends itself before the core hears of it.
  const broken = (detail: string) => {
    remove(t);
    o.failed(detail);
  };
  const t: Top = {
    o,
    log,
    draws: drawer(
      {
        name: "DeckShelvesHomeTop",
        routerHook: o.routerHook,
        portal: portalIn(),
        rootIn: ownRootIn(o.library),
        content: o.content,
        failed: broken,
        arrived: o.changed,
      },
      log,
    ),
    way: topWay(o.way, () => t.root, log),
    root: undefined,
    shown: false,
    ended: false,
    placed: false,
    lying: lying(),
    sizes: undefined,
    heardIn: undefined,
    heardRow: undefined,
  };

  return {
    ready(): void {
      if (t.shown) return;
      t.shown = true;
      o.changed();
    },
    /** The height of what the block draws now, 0 for nothing: read before the area writes to the
     *  Home, so the read lays nothing out again. */
    height: () => (t.root?.isConnected ? t.root.offsetHeight : 0),
    /** Puts the block right before `next`, over the row under it or pushing it down. */
    place: (next: HTMLElement, p: Placing) => place(t, next, p),
    /** Takes the block off the Home, with the area. */
    leave: () => leave(t),
    remove: () => remove(t),
  };
}

export type TopBlock = ReturnType<typeof topBlock>;
