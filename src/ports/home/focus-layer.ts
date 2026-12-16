// The plugin's layer over the client's focus ring. The client draws the ring on a layer of its own,
// beside the branch that holds the Home and above all of it, so what has to show over the ring
// goes on a layer of the plugin's beside that one, one level higher. It takes no input.
import type { Logger } from "@deck-shelves/core";
import { drawer } from "./area";
import { ownRootIn, portalIn } from "./reserve";
import { alone } from "./roots";

const LAYER_ID = "deck-shelves-home-above-focus";
const LAYER_STYLE = "position:absolute;inset:0;pointer-events:none;";

export interface FocusLayerOptions {
  readonly routerHook: unknown;
  readonly library: unknown;
  readonly content: () => unknown;
  readonly failed: (detail: string) => void;
  /** Asks the area to look at the Home again: the core marked the layer ready. */
  readonly changed: () => void;
}

interface Layer {
  readonly draws: ReturnType<typeof drawer>;
  node: HTMLElement | undefined;
  shown: boolean;
  ended: boolean;
}

const level = (style: CSSStyleDeclaration | undefined) =>
  style?.position === "absolute" && style.pointerEvents === "none" && /^\d+$/.test(style.zIndex)
    ? Number(style.zIndex)
    : undefined;

// The highest of the client's layers in the box that lie beside the Home, over it and taking no
// input; the plugin's own one is left out.
function highest(box: HTMLElement, home: HTMLElement): number | undefined {
  const view = box.ownerDocument.defaultView;
  const levels = Array.from(box.children)
    .filter((child) => child.id !== LAYER_ID && !child.contains(home))
    .flatMap((child) => level(view?.getComputedStyle(child)) ?? []);
  return levels.length > 0 ? Math.max(...levels) : undefined;
}

/** The nearest box above the Home with such a layer, and the level right over it. */
function placeOf(home: HTMLElement): { box: HTMLElement; z: number } | undefined {
  for (let box = home.parentElement; box; box = box.parentElement) {
    const z = highest(box, home);
    if (z !== undefined) return { box, z: z + 1 };
  }
  return undefined;
}

function nodeIn(page: Document): HTMLElement {
  const node = page.createElement("div");
  node.id = LAYER_ID;
  node.style.cssText = LAYER_STYLE;
  return node;
}

function leave(l: Layer): void {
  l.draws.into(undefined);
  l.node?.remove();
}

function place(l: Layer, home: HTMLElement): void {
  const at = l.shown && !l.ended ? placeOf(home) : undefined;
  if (!at) {
    leave(l);
    return;
  }
  const node = l.node ?? nodeIn(home.ownerDocument);
  l.node = node;
  node.style.zIndex = `${at.z}`;
  if (node.parentElement === at.box) return;
  at.box.append(node);
  alone(home.ownerDocument, node);
  l.draws.into(node);
}

/** The layer over the focus ring, from the core's mount to its removal. */
export function focusLayer(o: FocusLayerOptions, log: Logger) {
  const l: Layer = {
    draws: drawer(
      {
        name: "DeckShelvesAboveFocus",
        routerHook: o.routerHook,
        portal: portalIn(),
        rootIn: ownRootIn(o.library),
        content: o.content,
        failed: o.failed,
        arrived: () => undefined,
      },
      log,
    ),
    node: undefined,
    shown: false,
    ended: false,
  };

  return {
    ready(): void {
      if (l.shown) return;
      l.shown = true;
      o.changed();
    },
    /** Puts the layer beside the client's one over the Home the area is on, or takes it off. */
    place: (home: HTMLElement) => place(l, home),
    /** Takes the layer off, with the area. */
    leave: () => leave(l),
    remove(): void {
      if (l.ended) return;
      l.ended = true;
      leave(l);
      l.draws.stop();
    },
  };
}

export type FocusLayer = ReturnType<typeof focusLayer>;
