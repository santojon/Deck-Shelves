// The blocks of the client's own Home the plugin hides while its area is there: the one with the
// recents row and the ones with the Home's tabs. A block goes with `display: none`; the client's
// controller navigation still keeps the stops inside it, so the port hears when one is marked.
import type { HomeBlock } from "@deck-shelves/core";
import { marked, markedText } from "../../client/focus";
import type { Spot } from "./place";

const MARK = "data-ds-hidden";
/** The mark on a block of the plugin's own beside the area, never taken for one of the client's. */
export const OWN_BLOCK = "data-ds-own";
// The mark on a section another plugin put on the Home, which is not the client's either.
const SECTION = "data-home-section";
// The recents block clears the client's header. The block the plugin draws above it leaves that
// room itself, and so does the area while nothing of the plugin's is above it and the recents
// block is gone.
const HEADER_ROOM = "56px";
const STYLE = { attributes: true, attributeFilter: ["style"] };
const MARKS = {
  attributes: true,
  attributeFilter: ["class"],
  attributeOldValue: true,
  subtree: true,
};

/** The inline `display` a block had before it was hidden. */
interface Kept {
  readonly value: string;
  readonly priority: string;
}

const styled = (el: Element | null | undefined): el is HTMLElement => !!el && "style" in el;

/** Whether the plugin hides the block now. */
export const hiddenHere = (block: Element) => block.hasAttribute(MARK);

/** Whether the element lies in a block the plugin hides now. */
export const hiddenAround = (element: Element) => element.closest(`[${MARK}]`) !== null;

/** Whether the client lays its Home out with one large piece of art. */
export const largeArt = (page: Document) => page.querySelector(".BigArtMode") !== null;

const added = (block: Element) => block.hasAttribute(OWN_BLOCK) || block.hasAttribute(SECTION);

// Without the row's label, the block right before the area, past the plugin's own and the sections
// of other plugins, is the row's when it holds a grid, and in the client's large-art layout, whose
// single game carries no label.
function before(root: HTMLElement): HTMLElement | undefined {
  let block = root.previousElementSibling;
  while (block && added(block)) block = block.previousElementSibling;
  if (!styled(block)) return undefined;
  const known = block.querySelector('[role="grid"]') !== null || largeArt(root.ownerDocument);
  return known ? block : undefined;
}

// A block once known as the row's stays the row's while it lies beside the area: hidden, the
// client may stop drawing what told it apart.
const still = (root: HTMLElement, known: HTMLElement | undefined) =>
  known?.isConnected && known.parentElement === root.parentElement ? known : undefined;

/** The block of the client's recents row beside the area, never one that holds the area. */
export function recentsBeside(
  root: HTMLElement,
  spot: Spot | undefined,
  known: HTMLElement | undefined,
): HTMLElement | undefined {
  const block = spot?.recents ?? still(root, known) ?? before(root);
  return block?.contains(root) ? undefined : block;
}

const tabsBeside = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.parentElement?.children ?? [])
    .filter(styled)
    .filter((block) => block !== root && !block.hasAttribute(SECTION))
    .filter((block) => block.querySelector('[role="tablist"]') !== null);

function uncover(block: HTMLElement, kept: Kept | undefined): void {
  block.style.removeProperty("display");
  if (kept?.value) block.style.setProperty("display", kept.value, kept.priority);
}

function restore(block: HTMLElement, kept: Kept | undefined): void {
  uncover(block, kept);
  block.removeAttribute(MARK);
}

function cover(block: HTMLElement): void {
  if (block.style.display !== "none") block.style.setProperty("display", "none", "important");
}

/** Leaves the header's room above the element, or takes it away. */
export function headerRoom(root: HTMLElement, clear: boolean): void {
  if (clear) root.style.setProperty("margin-top", HEADER_ROOM, "important");
  else root.style.removeProperty("margin-top");
}

// What is wanted, of what the Home shows beside the root.
function targets(
  wanted: ReadonlySet<HomeBlock>,
  root: HTMLElement,
  recents: HTMLElement | undefined,
): Map<HTMLElement, HomeBlock> {
  const row = wanted.has("recents") ? recents : undefined;
  const tabs = wanted.has("tabs") ? tabsBeside(root) : [];
  const found = new Map<HTMLElement, HomeBlock>(tabs.map((block) => [block, "tabs"]));
  return row ? found.set(row, "recents") : found;
}

function show(hidden: Map<HTMLElement, Kept>, block: HTMLElement): void {
  restore(block, hidden.get(block));
  hidden.delete(block);
}

function hide(hidden: Map<HTMLElement, Kept>, block: HTMLElement, name: HomeBlock): void {
  const { style } = block;
  if (!hidden.has(block))
    hidden.set(block, {
      value: style.getPropertyValue("display"),
      priority: style.getPropertyPriority("display"),
    });
  cover(block);
  block.setAttribute(MARK, name);
}

const isElement = (node: Node): node is Element => node.nodeType === node.ELEMENT_NODE;
// Only a stop that takes the mark, not one that keeps it while its other classes change.
const markedIn = (records: MutationRecord[]) =>
  records.some(
    ({ target, oldValue }) => isElement(target) && marked(target) && !markedText(oldValue),
  );

/** The hides the core asked for, held on whatever the Home shows now; `entered` hears the
 *  navigation put its focus on a stop inside a hidden block. */
export function hiddenBlocks(entered: () => void = () => {}) {
  const wanted = new Set<HomeBlock>();
  const hidden = new Map<HTMLElement, Kept>();
  // The client can write a block's style again without making the block anew.
  const rewritten = new MutationObserver(() => Array.from(hidden.keys()).forEach(cover));
  const stops = new MutationObserver((records) => {
    if (markedIn(records)) entered();
  });

  // The records of the plugin's own writes go with the disconnect.
  function follow(): void {
    rewritten.disconnect();
    stops.disconnect();
    for (const block of hidden.keys()) {
      rewritten.observe(block, STYLE);
      stops.observe(block, MARKS);
    }
  }

  return {
    want: (block: HomeBlock) => void wanted.add(block),
    unwant: (block: HomeBlock) => void wanted.delete(block),

    /**
     * Hides what is wanted beside the root, and shows what was hidden and is not it any more;
     * `above` tells that a block of the plugin's above the recents leaves the header's room.
     */
    apply(root: HTMLElement, recents: HTMLElement | undefined, above = false): void {
      const now = targets(wanted, root, recents);
      const gone = Array.from(hidden.keys()).filter((block) => !now.has(block));
      for (const block of gone) show(hidden, block);
      for (const [block, name] of now) hide(hidden, block, name);
      headerRoom(root, !above && Array.from(now.values()).includes("recents"));
      follow();
    },

    /**
     * Reads a block's layout. A hidden block is back in the layout for the read alone, hidden
     * again before the page is drawn.
     */
    laidOut<T>(block: HTMLElement | undefined, read: () => T): T {
      const kept = block && hidden.get(block);
      if (!block || !kept) return read();
      uncover(block, kept);
      try {
        return read();
      } finally {
        cover(block);
      }
    },

    /** Shows every block again; what the core wants hidden stays wanted. */
    release(root: HTMLElement | undefined): void {
      for (const block of Array.from(hidden.keys())) show(hidden, block);
      follow();
      if (root) headerRoom(root, false);
    },

    /** Shows the blocks a copy that ended without showing them left hidden. */
    sweep(page: Document): void {
      const tagged = Array.from(page.querySelectorAll<HTMLElement>(`[${MARK}]`));
      for (const block of tagged.filter((left) => !hidden.has(left))) restore(block, undefined);
    },
  };
}

export type HiddenBlocks = ReturnType<typeof hiddenBlocks>;
