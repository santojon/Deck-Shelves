// The plugin's area on the client's Home, after the recents row once the core marks it ready and
// kept there as the client builds its Home again; with it, the block above the recents, the layer
// over the focus ring, the hidden blocks, the cards' look, the themes' marks and what covers it.
import type { HomePort, Logger } from "@deck-shelves/core";
import type { MainWindow } from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { listeners } from "../../client/notices";
import { atHome, menuOpen, pageOf } from "../../client/windows";
import type { PowerGuard } from "../power";
import { guarded } from "../shape";
import { type CardLook, cardAppearance } from "./appearance";
import { drawer } from "./area";
import { coveredNow, type HomeCover, homeCover } from "./covered";
import { type HiddenBlocks, hiddenBlocks, hiddenHere, recentsBeside } from "./blocks";
import { CARD, type HomeFocus, homeFocus, ROW, type Reach } from "./focus";
import { buttonsOf, type HomeOverlays, homeOverlays, type Stage } from "./overlay";
import { type Labels, labelsOf, sitsAt, type Spot, spotIn } from "./place";
import { ownRootIn, portalIn } from "./reserve";
import { alone, homeRoot } from "./roots";
import { type ThemeMarks, themeMarks } from "./themes";
import { appsIn, tileIn } from "./tiles";
import { type TopBlock, topBlock } from "./top";
import { type FocusLayer, focusLayer } from "./focus-layer";

export interface HomeSources {
  readonly client: Client;
  /** The loader's router hook, which draws a component in the client's own tree. */
  readonly routerHook: unknown;
  /** The loader's UI library, read last for the class names of the client's cards and rows. */
  readonly library: unknown;
  /** The table of the pad's buttons the UI port holds now. */
  readonly codes: () => unknown;
  /** The client's global object. */
  readonly scope: unknown;
  /** Whether a game runs now. */
  readonly gameRunning: () => boolean;
  /** Whether the edition may keep working now, and its changes: an area the Home left stays
   *  drawn while it may. */
  readonly guard?: Pick<PowerGuard, "clear" | "subscribe">;
  /** Tells a step of the start: the area's first place in a mount, or a Home without one. */
  readonly step?: (name: string) => void;
  /** Where the client's card measures stay from one start to the next. */
  readonly storage?: Storage;
}

/** What the port keeps across the areas the core mounts, one after another. */
interface Parts {
  readonly from: HomeSources;
  /** The Home's window, read and heard by this port alone. */
  readonly main: MainWindow;
  readonly log: Logger;
  readonly cards: CardLook;
  readonly blocks: HiddenBlocks;
  readonly marks: ThemeMarks;
  readonly focus: HomeFocus;
  readonly overlays: HomeOverlays;
  readonly cover: HomeCover;
  /** The block above the recents, while the core has one mounted. */
  top: TopBlock | undefined;
  /** The layer over the client's focus ring, while the core has one mounted. */
  above: FocusLayer | undefined;
  rebuilt(): void;
}

/** One area, from the core's mount to its removal. */
interface Area {
  readonly port: Parts;
  readonly changed: MutationObserver;
  readonly draws: ReturnType<typeof drawer>;
  /** The core marked the area ready. */
  shown: boolean;
  ended: boolean;
  root: HTMLElement | undefined;
  /** The block of the client's recents row, as last found beside the root. */
  recents: HTMLElement | undefined;
  /** The recents row was shown again while another window had the input. */
  back: boolean;
  placed: boolean;
  placedBefore: boolean;
  /** A Home without the area's place was told once in this mount. */
  toldNoPlace: boolean;
  /** The client's cards are still to be read. */
  unread: boolean;
  labels: Labels | undefined;
  /** The window the listeners are on, and whether its router was there to be heard. */
  wired: Window | undefined;
  routed: boolean;
  unwire: (() => void)[];
  frame: number | undefined;
  kept: ReturnType<typeof setTimeout> | undefined;
  retry: ReturnType<typeof setTimeout> | undefined;
  tries: { left: number; ms: number };
}

const ROOT_ID = "deck-shelves-home-root";
// The client takes a few frames to build its Home again; what the area puts above and over it
// stays for that long. The area's rows stay drawn while no game is open and the system is awake,
// so a Home the user comes back to shows them as they were, without drawing them anew.
const KEPT_MS = 600;
// A client that is still starting has no window yet: it is looked for again for about a minute,
// each wait twice the one before.
const FIRST_TRY = { left: 7, ms: 500 };
const REFUSED = "The Home did not take the plugin's area.";

function listen(view: Window, name: string, heard: () => void): () => void {
  view.addEventListener(name, heard);
  return () => view.removeEventListener(name, heard);
}

// The client has its texts a moment after it starts; the names are kept once it gives them.
function names(a: Area): Labels {
  if (!a.labels?.recents.length) a.labels = labelsOf(a.port.from.client.texts);
  return a.labels;
}

function unwired(a: Area): void {
  if (a.frame !== undefined) a.wired?.cancelAnimationFrame(a.frame);
  a.frame = undefined;
  for (const stop of a.unwire.splice(0)) stop();
  a.wired = undefined;
}

// One look at the next frame of the Home's window, however many changes ask for it.
function soon(a: Area): void {
  const view = a.wired;
  if (a.frame !== undefined || !view) return;
  a.frame = view.requestAnimationFrame(() => {
    a.frame = undefined;
    check(a);
  });
}

function tryLater(a: Area): void {
  if (a.tries.left === 0 || a.retry !== undefined) return;
  a.retry = setTimeout(() => {
    a.retry = undefined;
    a.tries = { left: a.tries.left - 1, ms: a.tries.ms * 2 };
    check(a);
  }, a.tries.ms);
}

// A window that loads its page again drops what listened to it, and says nothing once the new
// page is there.
function unloaded(a: Area): void {
  unwired(a);
  clearTimeout(a.retry);
  a.retry = undefined;
  a.tries = FIRST_TRY;
  lost(a);
  a.changed.disconnect();
  tryLater(a);
}

// A move may bring a page whose game art carries the client's compatibility mark.
function lookForMark(a: Area, after?: number): void {
  if (!a.port.from.gameRunning()) a.port.cards.lookForMark(after);
}

function moved(a: Area): void {
  soon(a);
  lookForMark(a);
}

// The window had the input elsewhere when the row came back, as it does while the side menu is
// open: the focus is asked for the row once the input is back.
function inputBack(a: Area): void {
  if (!a.back) return;
  a.back = false;
  a.port.focus.ask({ recents: true });
}

// The client tells its side menus apart a moment after its windows trade the input, so the Home is
// looked at again at its next frame too.
function inputMoved(a: Area): void {
  a.port.cover.look();
  soon(a);
}

// The client's cards may have another shape now: the window changed size, a sheet came or went, or
// the cards themselves changed.
function reshaped(a: Area): void {
  a.unread = true;
  soon(a);
}

// The listeners follow the window the client has now, and its router once the window has one.
function follow(a: Area, view: Window | undefined, routed: boolean): void {
  if (view === a.wired && routed === a.routed) return;
  unwired(a);
  if (!view) return;
  a.wired = view;
  a.routed = routed;
  a.unwire = [
    a.port.main.subscribe(() => moved(a)),
    listen(view, "pagehide", () => unloaded(a)),
    listen(view, "resize", () => reshaped(a)),
    listen(view, "focus", () => {
      inputBack(a);
      inputMoved(a);
    }),
    listen(view, "blur", () => inputMoved(a)),
  ];
}

function put(a: Area, root: HTMLElement, spot: Spot): boolean {
  const done = guarded(a.port.log, "the area was not put on the Home", () => {
    spot.parent.insertBefore(root, spot.before);
    return true;
  });
  if (!done) a.draws.fail(REFUSED);
  return done === true;
}

// While nothing of the area is in the document, any change of the Home's page may bring its
// place; with the router elsewhere, only the router's next move does.
function search(a: Area, main: MainWindow, page: Document | undefined): void {
  a.changed.disconnect();
  if (!page) tryLater(a);
  else if (atHome(main)) a.changed.observe(page.body, { childList: true, subtree: true });
}

// With the area in its place, only what holds it can take it out; the row is observed too until
// its cards have been read.
function observe(a: Area, root: HTMLElement, row: HTMLElement | undefined): void {
  a.changed.disconnect();
  for (let box = root.parentElement; box; box = box.parentElement)
    a.changed.observe(box, { childList: true });
  if (row) a.changed.observe(row, { childList: true, subtree: true });
}

// The block above goes right before the recents row's block, or before the area on a Home
// without one.
const above = (root: HTMLElement, recents: HTMLElement | undefined) =>
  recents?.parentElement === root.parentElement ? recents : root;

// The row right under the block above: the recents row while it shows, else the area's first.
const under = (root: HTMLElement, next: HTMLElement) => () =>
  next !== root && !hiddenHere(next) ? next : (root.querySelector(ROW) ?? undefined);

// That row's first card: a tile of the client's row, or a card of the plugin's.
const cardsUnder = (a: Area, root: HTMLElement, next: HTMLElement) => () => {
  const row = under(root, next)();
  return row === next ? tileIn(a.port.cards, next) : (row?.querySelector(CARD) ?? undefined);
};

// The row shown again pushes down the card that had the focus, and the client follows that card
// as its window gets the input back: the focus goes to the row, the top of the Home.
function showing(a: Area, recents: HTMLElement | undefined, write: () => void): void {
  const hidden = recents !== undefined && hiddenHere(recents);
  write();
  if (!hidden || hiddenHere(recents)) return;
  a.back = a.wired?.document.hasFocus() === false;
  a.port.focus.ask({ recents: true });
}

// The cards are read with the row in the layout: before it is hidden, the first time. So is the
// block above, before anything is written.
function hold(a: Area, root: HTMLElement, spot: Spot | undefined): void {
  const { blocks, cards, top } = a.port;
  const height = top?.height() ?? 0;
  const recents = recentsBeside(root, spot, a.recents);
  a.recents = recents;
  if (a.unread) a.unread = !blocks.laidOut(recents, () => cards.read(recents));
  const room = (beneath: boolean) =>
    showing(a, recents, () => blocks.apply(root, recents, beneath));
  const next = above(root, recents);
  const row = under(root, next);
  if (top) top.place(next, { height, room, row, cards: cardsUnder(a, root, next) });
  else room(false);
  a.port.above?.place(root);
  observe(a, root, a.unread ? recents : undefined);
}

function lost(a: Area): void {
  if (!a.placed) return;
  a.placed = false;
  a.port.log.debug("the Home's area left the Home");
  a.recents = undefined;
  a.port.marks.off();
  a.port.blocks.release(a.root);
  a.kept = setTimeout(() => {
    if (!a.port.from.guard?.clear()) a.draws.into(undefined);
    a.port.top?.leave();
    a.port.above?.leave();
  }, KEPT_MS);
  // Last: whoever hears the overlay close may remove the area.
  a.port.overlays.left();
}

// The area has its place: what it keeps up there starts, and the core hears of a Home built
// again.
function taken(a: Area, root: HTMLElement, spot: Spot | undefined): void {
  clearTimeout(a.kept);
  a.placed = true;
  a.unread = true;
  hold(a, root, spot);
  a.port.marks.on(root);
  a.draws.into(root);
  lookForMark(a, 0);
  if (a.placedBefore) {
    a.port.log.debug("the Home's area was placed again");
    a.port.rebuilt();
  } else a.port.from.step?.("the Home's area was placed");
  a.placedBefore = true;
}

function arrive(a: Area, spot: Spot): void {
  const page = spot.parent.ownerDocument;
  const root = a.root ?? homeRoot(page, ROOT_ID);
  a.root = root;
  a.port.focus.follow(root);
  a.port.blocks.sweep(page);
  alone(page, root);
  if (put(a, root, spot)) taken(a, root, spot);
}

// The root lies in the page: it goes back to its place when the client moved it. It can also
// come back by itself, with the box that held it. Its place is looked for at the Home alone: the
// Home can stay in the page under the page opened from it, whose tabs are not the Home's.
function settle(a: Area, root: HTMLElement): void {
  const spot = atHome(a.port.main) ? spotIn(root.ownerDocument, root, names(a)) : undefined;
  if (spot && !sitsAt(root, spot)) put(a, root, spot);
  if (a.placed) hold(a, root, spot);
  else taken(a, root, spot);
}

// Once a mount: a start whose Home never shows the area's place says so in the plugin's log.
function noPlace(a: Area, main: MainWindow, page: Document | undefined): void {
  if (a.toldNoPlace || !page || !atHome(main)) return;
  a.toldNoPlace = true;
  a.port.from.step?.("the Home shows no place for the area yet");
}

function seek(a: Area, main: MainWindow, page: Document | undefined): void {
  lost(a);
  if (a.ended) return;
  const spot = page && atHome(main) ? spotIn(page, undefined, names(a)) : undefined;
  if (spot) {
    arrive(a, spot);
    return;
  }
  noPlace(a, main, page);
  search(a, main, page);
}

const lying = (a: Area, page: Document | undefined) =>
  a.root?.isConnected && a.root.ownerDocument === page ? a.root : undefined;

function pass(a: Area): void {
  if (!a.shown || a.ended) return;
  const { main } = a.port;
  follow(a, main.view(), main.report().history);
  const page = pageOf(main);
  const root = lying(a, page);
  if (root) settle(a, root);
  else seek(a, main, page);
  // The Home can stay in the page a moment after the client moved on from it.
  if (!atHome(main)) a.port.overlays.left();
}

// Nothing the client's page does may throw into the client or the core.
function check(a: Area): void {
  guarded(a.port.log, "the Home was not looked at", () => pass(a));
  a.port.cover.look();
}

function ready(a: Area): void {
  if (a.shown) return;
  a.shown = true;
  check(a);
}

function remove(a: Area): void {
  if (a.ended) return;
  a.ended = true;
  clearTimeout(a.kept);
  clearTimeout(a.retry);
  unwired(a);
  a.changed.disconnect();
  a.port.overlays.gone();
  a.port.focus.stop();
  a.port.cards.rest();
  a.port.marks.off();
  a.port.blocks.release(a.root);
  a.draws.stop();
  a.root?.remove();
  a.port.cover.look();
}

function areaOf(port: Parts, content: () => unknown, failed: (detail: string) => void): Area {
  const { from, log } = port;
  // An area that failed ends itself: the client's blocks show again whenever the core removes it.
  const broken = (detail: string) => {
    remove(a);
    failed(detail);
  };
  const a: Area = {
    port,
    changed: new MutationObserver(() => soon(a)),
    draws: drawer(
      {
        name: "DeckShelvesHome",
        routerHook: from.routerHook,
        portal: portalIn(),
        rootIn: ownRootIn,
        content,
        failed: broken,
        arrived: () => check(a),
      },
      log,
    ),
    shown: false,
    ended: false,
    root: undefined,
    recents: undefined,
    back: false,
    placed: false,
    placedBefore: false,
    toldNoPlace: false,
    unread: true,
    labels: undefined,
    wired: undefined,
    routed: false,
    unwire: [],
    frame: undefined,
    kept: undefined,
    retry: undefined,
    tries: FIRST_TRY,
  };
  return a;
}

/**
 * The port, the focus on its area, and what takes a live area off the Home. With the area come
 * the overlay over the whole Home and the apps of the client's recents row.
 */
export function homePort(from: HomeSources, log: Logger) {
  const rebuilt = listeners<void>(log);
  const cards = cardAppearance(from.library, log, from.storage);
  let area: Area | undefined;
  const main = from.client.mainWindow();
  // The area while it sits on the Home; an area that was removed keeps what it last knew.
  const placed = () => (area?.placed && !area.ended ? area : undefined);
  // In front: the controller interface on its Home, with the area there and no game running.
  const front = () => !!placed() && !!pageOf(main) && atHome(main) && !from.gameRunning();
  // Any page of the controller interface, while no game runs and the loader draws its component.
  const anyPage = () => {
    const page = pageOf(main);
    return page && !from.gameRunning() && area?.draws.drawing() ? page : undefined;
  };

  const reach: Reach = {
    view: () => main.view(),
    root: () => placed()?.root,
    recents: () => placed()?.recents,
    tile: (appId) => tileIn(cards, placed()?.recents, appId),
    free: () => front() && !menuOpen(main) && !overlays.holding(),
  };
  const focus = homeFocus(reach, log);
  const stage: Stage = {
    page: (anywhere) => {
      if (anywhere) return anyPage();
      return front() && area?.draws.carries() ? area.root?.ownerDocument : undefined;
    },
    box: () => placed()?.root?.parentElement ?? undefined,
    cover: (shown) => area?.draws.cover(shown),
    get buttons() {
      return buttonsOf(from.codes());
    },
    focus,
  };
  const overlays = homeOverlays(stage, log);
  const cover = homeCover(() => coveredNow(main, placed()?.root), log);
  // The core asks for a block to go or come back, or its block above changed, while its area is
  // drawn.
  const again = () => {
    if (area) check(area);
  };
  const otherCards = () => {
    if (area?.placed) reshaped(area);
  };
  const unshaped = cards.reshaped(otherCards);
  const kept: Parts = {
    from,
    main,
    log,
    cards,
    blocks: hiddenBlocks(() => focus.onward()),
    marks: themeMarks(from.library, log, otherCards),
    focus,
    overlays,
    cover,
    top: undefined,
    above: undefined,
    rebuilt: () => rebuilt.tell(),
  };
  // A game starts, or the system goes to sleep, while the area is off the Home: it is let go.
  const held = from.guard?.subscribe(() => {
    if (area && !area.placed && !from.guard?.clear()) area.draws.into(undefined);
  });

  const port: HomePort = {
    mount(content, failed) {
      if (area) remove(area);
      const made = areaOf(kept, content, failed);
      area = made;
      return { ready: () => ready(made), remove: () => remove(made) };
    },
    mountTop(content, failed) {
      kept.top?.remove();
      const made = topBlock(
        {
          routerHook: from.routerHook,
          content,
          failed,
          changed: again,
          way: {
            codes: from.codes,
            free: reach.free,
            recents: reach.recents,
            tile: () => reach.tile(),
            area: reach.root,
          },
        },
        log,
      );
      kept.top = made;
      return {
        ready: () => made.ready(),
        remove() {
          made.remove();
          if (kept.top !== made) return;
          kept.top = undefined;
          again();
        },
      };
    },
    aboveFocus(content, failed) {
      kept.above?.remove();
      const made = focusLayer(
        { routerHook: from.routerHook, content, failed, changed: again },
        log,
      );
      kept.above = made;
      return {
        ready: () => made.ready(),
        remove() {
          made.remove();
          if (kept.above === made) kept.above = undefined;
        },
      };
    },
    hideNative(block) {
      kept.blocks.want(block);
      again();
      return () => {
        kept.blocks.unwant(block);
        again();
      };
    },
    covered: cover.reading,
    subscribeRebuilt: (listener) => rebuilt.add(listener),
    overlay: (options) => overlays.open(options),
    recentsRow: () => appsIn(cards, placed()?.recents),
    cardAppearance: cards.member,
  };
  return {
    port,
    focus,
    /** Where the area, the client's recents row and its tiles are now. */
    reach,
    /** Hears the Home built again, as the port's own subscription does. */
    rebuilt: (listener: () => void) => rebuilt.add(listener),
    stop() {
      held?.();
      overlays.stop();
      focus.stop();
      unshaped();
      cards.stop();
      if (area) remove(area);
      kept.top?.remove();
      kept.above?.remove();
      kept.marks.stop();
    },
  };
}
