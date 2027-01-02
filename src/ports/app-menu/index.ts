// The core's App menu port: its entries kept in the client's game menus, and the client's game
// menu opened for a card of the plugin's or a tile of the recents row showing a shelf; where that
// menu cannot be drawn, the core opens its own for a card, and a tile's press goes to the client.
import type { AppMenuContext, AppMenuEntry, AppMenuPort, Logger } from "@deck-shelves/core";
import type { CoreStart } from "@deck-shelves/core/integrations";
import type { ClientPlaces } from "@open-gaming-tools/steam";
import { appOfOverview, GAME_MENU_PROPS } from "@open-gaming-tools/steam/engine";
import type { ReactElement } from "react";
import { focusedIn } from "../../client/focus";
import type { Reach } from "../home/focus";
import { memberOf, methodOf } from "../shape";
import { elementsOf, removeOwn, separatorOf, type ItemParts } from "./items";
import { openClientMenu } from "./open";
import { loaderParts, type MenuParts, partOf, type PartsSource, placesParts } from "./parts";
import { type Attachment, entryPlacer, isMenuClass, type MenuEvent } from "./place";
import { rowButton } from "./row-button";

export interface AppMenuSources {
  /** The loader's UI library. */
  readonly library: unknown;
  readonly places: ClientPlaces;
  /** The client's store of apps, which gives an app's overview. */
  readonly apps: unknown;
  /** Where the plugin's cards and the recents row's tiles are on the Home. */
  readonly home: Pick<Reach, "view" | "root" | "recents" | "tile">;
  /** Hears the client build its Home again. */
  readonly rebuilt: (listener: () => void) => () => void;
}

type Provider = (context: AppMenuContext) => readonly AppMenuEntry[];
type Card = { readonly appId: number; readonly shelfId: string; readonly index: number };

interface State {
  readonly from: AppMenuSources;
  readonly log: Logger;
  readonly loader: ReturnType<typeof loaderParts>;
  readonly sources: readonly PartsSource[];
  readonly placer: ReturnType<typeof entryPlacer>;
  provider: Provider | undefined;
  attached: Attachment | undefined;
  attachedTo: unknown;
  /** The last game menu that mounted shows the entries the attachment put in it. */
  placing: boolean;
  /** The card a menu was last opened for: the menus of its app are that card's. */
  card: Card | undefined;
  reading: boolean;
  /** The places reader's menu was told in the log. */
  told: boolean;
  stopped: boolean;
}

const part = <K extends keyof MenuParts>(s: State, name: K) => partOf(s.sources, name);

const itemParts = (s: State): ItemParts => ({
  entry: part(s, "entry"),
  submenu: part(s, "submenu"),
  separator: part(s, "separator"),
});

function contextOf(s: State, appId: number): AppMenuContext {
  const card = s.card?.appId === appId ? s.card : undefined;
  return card ? { appId, card: { shelfId: card.shelfId, index: card.index } } : { appId };
}

// The menu's app: the one its props name, or the one its list names, as on a body's update.
function appOf(s: State, list: unknown, props: unknown): number | undefined {
  const named = appOfOverview(memberOf(props, GAME_MENU_PROPS.overview));
  return named ?? part(s, "appOf")?.(list);
}

function itemsFor(s: State, list: unknown, props: unknown): ReactElement[] {
  const appId = appOf(s, list, props);
  if (!s.provider || appId === undefined) return [];
  return elementsOf(s.provider(contextOf(s, appId)), itemParts(s));
}

// The places reader finds the menu only while one shows: a menu that just mounted asks it once.
function readPlaces(s: State): void {
  if (s.from.places.gameMenu || s.reading || s.stopped) return;
  s.reading = true;
  queueMicrotask(() => {
    s.reading = false;
    if (!s.stopped) void s.from.places.read();
  });
}

function mounted(s: State, placed: boolean): void {
  s.placing = placed;
  settle(s);
  readPlaces(s);
}

function heard(s: State, event: MenuEvent): void {
  if (event.type === "mounted") mounted(s, event.placed);
  else if (event.type === "attach-failed") s.log.warn("the client's game menu took no entries");
  else if (event.type === "failed") s.log.debug("a pass over the client's game menu failed");
}

function attach(s: State, menu: unknown): Attachment | undefined {
  return s.placer.attach({
    menu,
    check: (candidate, props) => part(s, "check")?.(candidate, props) === true,
    entries: (list, props) => itemsFor(s, list, props),
    remove: removeOwn,
    separator: () => separatorOf(itemParts(s)),
    events: (event) => heard(s, event),
  });
}

function placesChanged(s: State): void {
  if (!s.told && s.from.places.gameMenu) {
    s.told = true;
    s.log.info("the client's game menu is read from its own tree");
  }
  settle(s);
}

// A class derived from the attached one needs no attachment of its own while the entries reach the
// menus it draws: changing over would take them out of the menu that shows.
const serves = (s: State, menu: unknown) =>
  menu === s.attachedTo || (s.placing && isMenuClass(menu, s.attachedTo));

// The entries go on the class the parts name while the core gives them, and nowhere otherwise.
function settle(s: State): void {
  const menu = s.provider ? part(s, "menu") : undefined;
  if (serves(s, menu)) return;
  s.attached?.detach();
  s.attached = menu === undefined ? undefined : attach(s, menu);
  s.attachedTo = s.attached ? menu : undefined;
  s.placing = false;
  if (s.attached) s.log.debug("the plugin's entries went into the client's game menu");
}

const showOf = (s: State) => methodOf(s.from.library, "showContextMenu");

function cardIn(root: HTMLElement | undefined, card: Card): Element | undefined {
  const rows = Array.from(root?.querySelectorAll("[data-shelfid]") ?? []);
  const row = rows.find((element) => element.getAttribute("data-shelfid") === card.shelfId);
  return row?.querySelector(`[data-ds-card][data-appid="${card.appId}"]`) ?? undefined;
}

// Only while the entries are attached: a menu drawn without them would lack the card's.
function opened(
  s: State,
  card: Card,
  anchor: Element,
  show: NonNullable<ReturnType<typeof showOf>>,
): boolean {
  if (!s.attached) return false;
  const overview = methodOf(s.from.apps, "GetAppOverviewByAppID")?.(card.appId);
  return openClientMenu({ anchor, overview, show, renderer: part(s, "renderer") });
}

/** Opens the client's game menu for the card; false when it could not. */
function openFor(s: State, card: Card, anchor: Element | undefined): boolean {
  s.card = card;
  s.loader.look();
  settle(s);
  const show = showOf(s);
  const page = s.from.home.view()?.document;
  const at = anchor ?? (page && focusedIn(page));
  return show !== undefined && !!at && opened(s, card, at, show);
}

type Recents = NonNullable<CoreStart["features"]>["recents"];

function openFromRow(s: State, recents: Recents): boolean {
  const appId = recents.menuApp();
  const shelfId = recents.shelf();
  if (appId === undefined || shelfId === undefined) return false;
  const index = recents.games().indexOf(appId);
  return openFor(s, { appId, shelfId, index }, s.from.home.tile(appId));
}

/** The port, what the bindings put in the client on their own, and what stops it all. */
export function appMenuPort(from: AppMenuSources, log: Logger) {
  const loader = loaderParts(from.library);
  const s: State = {
    from,
    log,
    loader,
    sources: [placesParts(from.places), loader],
    placer: entryPlacer(),
    provider: undefined,
    attached: undefined,
    attachedTo: undefined,
    placing: false,
    card: undefined,
    reading: false,
    told: false,
    stopped: false,
  };
  const unheard = from.places.subscribe(() => placesChanged(s));
  const port: AppMenuPort = {
    entries(provider) {
      s.provider = provider;
      loader.look();
      settle(s);
      return () => {
        if (s.provider !== provider) return;
        s.provider = undefined;
        settle(s);
      };
    },
    openForCard(appId, shelfId, index = -1) {
      const card = { appId, shelfId, index };
      return openFor(s, card, cardIn(from.home.root(), card));
    },
  };
  return {
    port,
    /** The menu button on the recents row's tiles, while the copy holds the menu and the row. */
    follow(start: CoreStart): () => void {
      const recents = start.features?.recents;
      if (!recents) return () => {};
      const button = rowButton({
        wanted: () => start.copies.holds("appMenu") && recents.inUse(),
        page: () => from.home.view()?.document,
        block: () => from.home.recents(),
        pressed: () => openFromRow(s, recents),
      });
      const stops = [
        start.copies.subscribe(button.settle),
        recents.subscribe(button.settle),
        from.rebuilt(button.settle),
      ];
      button.settle();
      return () => {
        for (const stop of stops) stop();
        button.stop();
      };
    },
    stop() {
      s.stopped = true;
      s.provider = undefined;
      settle(s);
      unheard();
    },
  };
}
