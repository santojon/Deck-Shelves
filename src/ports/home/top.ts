// The plugin's block at the top of the Home: a root of its own right before the block of the
// client's recents row, beside it and never inside, so it stays when the recents are hidden. It
// follows the area: it is on the Home while the area is, and goes back to its place with it.
import type { Logger } from "@deck-shelves/core";
import { guarded } from "../shape";
import { drawer } from "./area";
import { headerRoom, OWN_BLOCK } from "./blocks";
import { ownRootIn, portalIn } from "./reserve";

const TOP_ID = "deck-shelves-home-top";
const TOP_STYLE = "width:100%;display:block;position:relative;z-index:0;margin:0;padding:0;";
const REFUSED = "The Home did not take the plugin's block.";

export interface TopOptions {
  /** The loader's router hook, which draws a component in the client's own tree. */
  readonly routerHook: unknown;
  readonly content: () => unknown;
  readonly failed: (detail: string) => void;
  /** Asks the area to look at the Home again: the block was marked ready or changed its size. */
  readonly changed: () => void;
}

interface Top {
  readonly o: TopOptions;
  readonly log: Logger;
  readonly draws: ReturnType<typeof drawer>;
  root: HTMLElement | undefined;
  shown: boolean;
  ended: boolean;
  placed: boolean;
  /** Hears the block's size change, on the window of the page it lies in. */
  sizes: ResizeObserver | undefined;
  heardIn: Document | undefined;
}

function rootFor(page: Document): HTMLElement {
  const root = page.createElement("div");
  root.id = TOP_ID;
  root.setAttribute(OWN_BLOCK, "top");
  root.style.cssText = TOP_STYLE;
  return root;
}

// A block left by a copy that ended without taking it out would show a second, dead one.
function alone(page: Document, root: HTMLElement): void {
  const others = Array.from(page.querySelectorAll(`#${TOP_ID}`)).filter((el) => el !== root);
  for (const other of others) other.remove();
}

// The block's content comes and goes on its own, as the core draws it: a change of its size asks
// for the header's room again.
function hearSizes(t: Top, root: HTMLElement): void {
  const page = root.ownerDocument;
  if (t.heardIn === page) return;
  t.sizes?.disconnect();
  const Sizes = page.defaultView?.ResizeObserver;
  t.sizes = Sizes ? new Sizes(() => t.o.changed()) : undefined;
  t.sizes?.observe(root);
  t.heardIn = page;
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

function place(t: Top, next: HTMLElement, drawn: boolean): void {
  if (!t.shown || t.ended) return;
  const root = t.root ?? rootFor(next.ownerDocument);
  t.root = root;
  alone(next.ownerDocument, root);
  put(t, root, next);
  headerRoom(root, drawn);
  hearSizes(t, root);
  if (!t.placed) t.draws.into(root);
  t.placed = true;
}

function leave(t: Top): void {
  t.placed = false;
  t.draws.into(undefined);
  t.root?.remove();
}

function remove(t: Top): void {
  if (t.ended) return;
  t.ended = true;
  t.sizes?.disconnect();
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
        rootIn: ownRootIn,
        content: o.content,
        failed: broken,
        arrived: o.changed,
      },
      log,
    ),
    root: undefined,
    shown: false,
    ended: false,
    placed: false,
    sizes: undefined,
    heardIn: undefined,
  };

  return {
    ready(): void {
      if (t.shown) return;
      t.shown = true;
      o.changed();
    },
    /** Whether the block has something drawn now; read before the area's pass writes anything. */
    drawn: () => !!t.root?.isConnected && t.root.offsetHeight > 0,
    /** Puts the block right before `next`, leaving the header's room above it while it is drawn. */
    place: (next: HTMLElement, drawn: boolean) => place(t, next, drawn),
    /** Takes the block off the Home, with the area. */
    leave: () => leave(t),
    remove: () => remove(t),
  };
}

export type TopBlock = ReturnType<typeof topBlock>;
