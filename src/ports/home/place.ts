// Where the plugin's area goes on the client's Home: in the Home's scrolling box, right after the
// block that holds the recents row. The row is known by the client's own text for it; a Home that
// shows none takes the area before the block of its tabs.
import type { ClientTexts } from "@open-gaming-tools/steam";
import { textsFor } from "../../client/texts";

/** The Home's box, the node the area goes before, and the recents row's block when known. */
export interface Spot {
  readonly parent: HTMLElement;
  readonly before: ChildNode | null;
  readonly recents?: HTMLElement;
}

export interface Labels {
  readonly recents: readonly string[];
  readonly tabs: readonly string[];
}

// The client's tokens for the row: its usual title, and the two of its large-art layout.
const RECENTS = ["#LibraryHome_RecentGames", "#Showcase_RecentGames", "#Showcase_CurrentGame"];
const TABS = ["#HomeTab_WhatsNew", "#HomeTab_Friends", "#HomeTab_Recommended"];
// How far up from the row the Home's box is looked for.
const HOPS = 12;
const SCROLLING = new Set(["auto", "scroll"]);

const lowered = (texts: ClientTexts, tokens: readonly string[]) =>
  Array.from(new Set(tokens.flatMap((token) => textsFor(texts, token)))).map((text) =>
    text.toLowerCase(),
  );

/** The client's names for the recents row and for the Home's tabs, in lower case. */
export const labelsOf = (texts: ClientTexts): Labels => ({
  recents: lowered(texts, RECENTS),
  tabs: lowered(texts, TABS),
});

const styleOf = (el: Element) => el.ownerDocument.defaultView?.getComputedStyle(el);

/** Whether nothing from the element up to the body is out of the layout. */
/** Scrolls every box that holds the element back to its top. */
export function toTop(el: Element): void {
  for (let at = el.parentElement; at; at = at.parentElement) {
    if (at.scrollTop > 0) at.scrollTop = 0;
  }
}

export function displayed(el: HTMLElement): boolean {
  for (let at: HTMLElement | null = el; at && at !== el.ownerDocument.body; at = at.parentElement)
    if (styleOf(at)?.display === "none") return false;
  return true;
}

const scrolls = (box: HTMLElement) =>
  displayed(box) && SCROLLING.has(styleOf(box)?.overflowY ?? "");
const overflows = (box: HTMLElement) => scrolls(box) && box.scrollHeight > box.clientHeight;
const several = (box: HTMLElement) => box.childElementCount > 1 && displayed(box);

// Each ancestor below the body, nearest first, with the child that leads to it.
function* steps(from: HTMLElement): Generator<[HTMLElement, HTMLElement]> {
  const top = from.ownerDocument.body;
  let child = from;
  for (let box = child.parentElement; box && box !== top; box = child.parentElement) {
    yield [child, box];
    child = box;
  }
}

// The Home scrolls as one box: the nearest one that overflows, else one that would, else the
// nearest that holds more than this block. Never a box that is out of the layout.
function boxOf(from: HTMLElement): [HTMLElement, HTMLElement] | undefined {
  const near = Array.from(steps(from)).slice(0, HOPS);
  const first = (fits: (box: HTMLElement) => boolean) => near.find(([, box]) => fits(box));
  return first(overflows) ?? first(scrolls) ?? first(several);
}

const quoted = (text: string) => text.replace(/["\\]/g, "\\$&");

function labelled(page: Document, labels: readonly string[]): HTMLElement[] {
  if (labels.length === 0) return [];
  const selector = labels.map((label) => `[aria-label*="${quoted(label)}" i]`).join(", ");
  return Array.from(page.querySelectorAll<HTMLElement>(selector));
}

function afterRecents(page: Document, own: HTMLElement | undefined, labels: Labels) {
  const row = labelled(page, labels.recents).find((el) => !own?.contains(el));
  const found = row && boxOf(row);
  return found && { parent: found[1], before: found[0].nextSibling, recents: found[0] };
}

const says = (el: HTMLElement, labels: readonly string[]) => {
  const text = (el.textContent ?? "").toLowerCase();
  return labels.some((label) => text.includes(label));
};

function beforeTabs(page: Document, own: HTMLElement | undefined, labels: Labels) {
  const lists = Array.from(page.querySelectorAll<HTMLElement>('[role="tablist"]'));
  const tabs = lists.find((list) => !own?.contains(list) && says(list, labels.tabs));
  const found = tabs && boxOf(tabs);
  return found && { parent: found[1], before: found[0] };
}

/** The area's place in a document that shows the Home; `own` is the area's root, never a guide. */
export const spotIn = (
  page: Document,
  own: HTMLElement | undefined,
  labels: Labels,
): Spot | undefined => afterRecents(page, own, labels) ?? beforeTabs(page, own, labels);

/** Whether the root already sits at the spot. Putting it there again would take it out first. */
export const sitsAt = (root: HTMLElement, spot: Spot): boolean =>
  root.parentElement === spot.parent && (spot.before === root || root.nextSibling === spot.before);
