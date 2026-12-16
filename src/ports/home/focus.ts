// The focus on the Home, put where the core asks: on a card of the plugin's rows or on a tile of
// the client's recents row. A request lives until it lands, since a card can be drawn after it is
// asked for, and for a while after, against a focus the client moves by itself. A press ends it.
import type { Logger } from "@deck-shelves/core";
import { focused, focusedIn, isField, leaveField, nodeOf, take, wake } from "../../client/focus";
import { positiveOf } from "../../client/values";
import { guarded, isObject, memberOf, methodOf } from "../shape";

/** A place on the Home: a row of the plugin's or the client's recents row, at an app when given. */
export type Target =
  | { readonly row: string; readonly appId?: number }
  | { readonly recents: true; readonly appId?: number };

/** What the focus is asked to go to: a place, or the very element that had it. */
type Wanted = Target | { readonly element: Element };

/** What the keeper reads of the Home. */
export interface Reach {
  /** The window of the Home. */
  view(): Window | undefined;
  /** The area's root while it sits on the Home. */
  root(): HTMLElement | undefined;
  /** The block of the client's recents row beside the area. */
  recents(): HTMLElement | undefined;
  /** The row's tile for an app, or its first. */
  tile(appId?: number): HTMLElement | undefined;
  /** The Home is in front and nothing else has the input: no game, no side menu, no overlay. */
  free(): boolean;
}

interface Tries {
  readonly left: number;
  readonly ms: number;
}

interface Keeper {
  readonly reach: Reach;
  readonly log: Logger;
  /** The live request. */
  wanted: Wanted | undefined;
  /** It reached its element once. */
  landed: boolean;
  /** The tries left before it lands, and the times it may be taken back after. */
  tries: Tries;
  takes: number;
  /** The next try, or the end of the request once landed. */
  timer: ReturnType<typeof setTimeout> | undefined;
  /** Looks again when the area draws something. */
  readonly drawn: MutationObserver;
  /** What listens on the Home's window while a request lives. */
  heard: (() => void)[];
  /** The element last asked to take the focus, and the row a missing card was scrolled to. */
  pushed: Element | undefined;
  brought: Element | undefined;
  /** The place that last had the focus, and the root whose cards tell it. */
  last: Target | undefined;
  followed: HTMLElement | undefined;
}

// Seven tries in about six seconds, each wait twice the one before.
const FIRST: Tries = { left: 6, ms: 100 };
const HELD_MS = 5_000;
const RETAKES = 5;
// What tells that the user is the one moving.
const USER = ["vgp_ondirection", "vgp_onbuttondown", "pointerdown", "keydown"];
/** A row of the plugin's on the Home. */
export const ROW = "[data-shelfid]";
/** A card of the plugin's rows. */
export const CARD = "[data-ds-card]";
const TITLE = "[data-ds-title-position]";
const CENTRED = { block: "center", inline: "center", behavior: "instant" };

// Not `instanceof`: the Home's elements belong to another window.
const isElement = (value: unknown): value is Element =>
  isObject(value) && memberOf(value, "nodeType") === 1;

const ours = (k: Keeper, element: Element) => k.reach.root()?.contains(element) === true;

// The Home's own box, which holds the client's rows beside the area.
const beside = (k: Keeper, element: Element) =>
  k.reach.root()?.parentElement?.contains(element) === true;

const rowIn = (root: HTMLElement, id: string) =>
  Array.from(root.querySelectorAll(ROW)).find((row) => row.getAttribute("data-shelfid") === id);

const known = (stop: Element) => nodeOf(stop) !== undefined;

// A row's title is a stop only while the row is folded; open, the navigation does not know it.
function titleOf(row: Element): Element | undefined {
  const title = row.querySelector(TITLE);
  return title && known(title) ? title : undefined;
}

// A row's own choice is the first of its cards the navigation knows, since a card that only
// decorates the row takes no focus; or its title while it is folded.
function stopIn(row: Element, appId: number | undefined): Element | undefined {
  const cards = Array.from(row.querySelectorAll(CARD));
  if (appId !== undefined) return cards.find((c) => c.getAttribute("data-appid") === `${appId}`);
  return cards.find(known) ?? cards[0] ?? titleOf(row);
}

// A row far down the Home draws its cards only once it is near the screen.
function bring(k: Keeper, row: Element): void {
  if (k.brought === row) return;
  k.brought = row;
  guarded(k.log, "the row was not scrolled to", () => methodOf(row, "scrollIntoView")?.(CENTRED));
}

function cardFor(k: Keeper, target: { row: string; appId?: number }): Element | undefined {
  const root = k.reach.root();
  const row = root && rowIn(root, target.row);
  const stop = row && stopIn(row, target.appId);
  if (row && !stop) bring(k, row);
  return stop;
}

// With no app asked for, a row that already has the focus keeps it where it is.
function tileFor(k: Keeper, appId: number | undefined): Element | undefined {
  const block = k.reach.recents();
  const active = block && focusedIn(block.ownerDocument);
  if (appId === undefined && active && block.contains(active)) return active;
  return k.reach.tile(appId);
}

function elementOf(k: Keeper, wanted: Wanted): Element | undefined {
  if ("element" in wanted) return wanted.element.isConnected ? wanted.element : undefined;
  return "recents" in wanted ? tileFor(k, wanted.appId) : cardFor(k, wanted);
}

// A card of the plugin's moves only through the navigation, and one the navigation does not know
// is left alone: the document's focus alone on it would part it from what the D-pad follows. An
// element of the client's can have no node, and then holds the focus as any element does.
function shift(element: Element, client: boolean, reveal: boolean): void {
  if (!client && !known(element)) return;
  wake(element);
  leaveField(element);
  if (reveal) methodOf(element, "scrollIntoView")?.(CENTRED);
  if (!take(element) && client) methodOf(element, "focus")?.();
}

// The client's row asked for with no app is scrolled to its first tile. A tile asked for by its
// app is not: taking the focus scrolls to it, and scrolling first shifts the row too far.
const rowAlone = (wanted: Wanted | undefined) =>
  wanted !== undefined && "recents" in wanted && wanted.appId === undefined;

function move(k: Keeper, element: Element): void {
  const client = !ours(k, element);
  const reveal = rowAlone(k.wanted);
  guarded(k.log, "the focus was not moved", () => shift(element, client, reveal));
}

function still(k: Keeper): void {
  clearTimeout(k.timer);
  k.timer = undefined;
  k.drawn.disconnect();
  for (const stop of k.heard.splice(0)) stop();
  k.wanted = undefined;
  k.landed = false;
  k.pushed = undefined;
  k.brought = undefined;
}

// Before it lands, a request is pushed at each try, and at once when its element first shows.
function push(k: Keeper, element: Element, insist: boolean): void {
  if (!insist && k.pushed === element) return;
  k.pushed = element;
  move(k, element);
}

// Whether the focus is where the client alone could have put it: nowhere, on its own Home or in
// a text field. One that went into the plugin's area, or anywhere else, was not the client's.
function drifted(k: Keeper, element: Element): boolean {
  const active = focusedIn(element.ownerDocument);
  if (!active || element.contains(active)) return true;
  return !ours(k, active) && (beside(k, active) || isField(active));
}

// After it landed, a request only takes back what the client took, a few times.
function defend(k: Keeper, element: Element): void {
  if (k.takes > 0 && drifted(k, element)) {
    k.takes -= 1;
    move(k, element);
  } else still(k);
}

function pull(k: Keeper, element: Element, insist: boolean): void {
  if (k.landed) defend(k, element);
  else push(k, element, insist);
}

const placeOf = (wanted: Wanted): Target | undefined => ("element" in wanted ? undefined : wanted);

function arrive(k: Keeper, wanted: Wanted): void {
  if (k.landed) return;
  k.landed = true;
  k.last = placeOf(wanted) ?? k.last;
  clearTimeout(k.timer);
  k.timer = setTimeout(() => still(k), HELD_MS);
}

// The navigation answers a take even for a node it cannot reach, so the element is asked after.
function settle(k: Keeper, wanted: Wanted, element: Element, insist: boolean): void {
  if (!focused(element)) pull(k, element, insist);
  if (k.wanted === wanted && focused(element)) arrive(k, wanted);
}

/** One look at the live request, at a try or at a sign from the page. */
function look(k: Keeper, insist: boolean): void {
  const wanted = k.wanted;
  const element = wanted && k.reach.free() ? elementOf(k, wanted) : undefined;
  if (wanted && element) settle(k, wanted, element, insist);
}

const sign = (k: Keeper) =>
  void guarded(k.log, "the focus was not looked at", () => look(k, false));

function hear(k: Keeper, names: readonly string[], run: (event: Event) => void): void {
  const view = k.reach.view();
  if (!view) return;
  for (const name of names) view.addEventListener(name, run, true);
  k.heard.push(() => {
    for (const name of names) view.removeEventListener(name, run, true);
  });
}

function observe(k: Keeper): void {
  const root = k.reach.root();
  k.drawn.disconnect();
  if (root) k.drawn.observe(root, { childList: true, subtree: true });
}

function later(k: Keeper): void {
  const { left, ms } = k.tries;
  if (left === 0) {
    still(k);
    return;
  }
  k.tries = { left: left - 1, ms: ms * 2 };
  k.timer = setTimeout(() => retry(k), ms);
}

function retry(k: Keeper): void {
  k.timer = undefined;
  observe(k);
  guarded(k.log, "the focus was not tried", () => look(k, true));
  // A request that landed, or one made while this one moved, already has its own timer.
  if (k.wanted && k.timer === undefined) later(k);
}

// A button held down keeps sending its press: only the press itself is the user moving.
function pressed(k: Keeper, event: Event): void {
  if (memberOf(memberOf(event, "detail"), "is_repeat") !== true) still(k);
}

function ask(k: Keeper, wanted: Wanted): void {
  still(k);
  k.wanted = wanted;
  k.tries = FIRST;
  k.takes = RETAKES;
  hear(k, USER, (event) => pressed(k, event));
  hear(k, ["focusin"], () => sign(k));
  retry(k);
}

function restore(k: Keeper): void {
  if (k.last) ask(k, k.last);
}

// The element that had the focus keeps the document's focus while the navigation marks a stop
// the user cannot see: one of the area's goes back to it, one from above goes on to the first row.
function onward(k: Keeper): void {
  const root = k.reach.root();
  const active = root?.ownerDocument.activeElement;
  const row = root?.querySelector(ROW)?.getAttribute("data-shelfid");
  if (active && root?.contains(active)) ask(k, { element: active });
  else if (row) ask(k, { row });
}

// The card the focus moved to, for a later return to it.
function seen(k: Keeper, event: Event): void {
  const card = isElement(event.target) ? event.target.closest(CARD) : null;
  const row = card?.closest(ROW)?.getAttribute("data-shelfid");
  const appId = positiveOf(Number(card?.getAttribute("data-appid")));
  if (row && appId) k.last = { row, appId };
}

/** Moves and keeps the focus on the Home; `stop` ends a live request. */
export function homeFocus(reach: Reach, log: Logger) {
  const k: Keeper = {
    reach,
    log,
    wanted: undefined,
    landed: false,
    tries: FIRST,
    takes: RETAKES,
    timer: undefined,
    drawn: new MutationObserver(() => sign(k)),
    heard: [],
    pushed: undefined,
    brought: undefined,
    last: undefined,
    followed: undefined,
  };
  const follow = (event: Event) => seen(k, event);
  const unfollow = () => {
    k.followed?.removeEventListener("focusin", follow);
    k.followed = undefined;
  };

  return {
    /** Asks the focus for a place; a later request takes the place of a live one. */
    ask: (target: Target) => ask(k, target),
    /** Gives the focus back to an element that had it; to the last place, once it is gone. */
    back(element: Element | undefined): void {
      if (element?.isConnected) ask(k, { element });
      else restore(k);
    },
    /** Asks the focus for the place that last had it. */
    restore: () => restore(k),
    /** Takes the focus out of a block the plugin hides, into the area. */
    onward: () => onward(k),
    /** Follows the cards of the area's root; undefined follows none. */
    follow(root: HTMLElement | undefined): void {
      if (root === k.followed) return;
      unfollow();
      k.followed = root;
      root?.addEventListener("focusin", follow);
    },
    stop(): void {
      still(k);
      unfollow();
    },
  };
}

export type HomeFocus = ReturnType<typeof homeFocus>;
