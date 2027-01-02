// @vitest-environment jsdom
import type { AppMenuContext, AppMenuEntry } from "@deck-shelves/core";
import type { CoreStart } from "@deck-shelves/core/integrations";
import type { ClientPlaces, ClientPlacesReport, GameMenu } from "@open-gaming-tools/steam";
import { MENU_INITIAL_ITEM as initialItem } from "@open-gaming-tools/steam/engine";
import { describe, expect, it, vi } from "vitest";
import { appMenuPort } from "../../ports/app-menu";
import { isGameMenuList } from "../../ports/app-menu/check";
import {
  type El,
  el,
  gameMenuWorld,
  keysOf,
  libraryOver,
  MenuGroup,
  MenuItem,
  mountMenu,
  topLevelList,
  type World,
} from "./fake-game-menu";
import { quietLog } from "./fake-loader";

const ENTRIES: readonly AppMenuEntry[] = [
  { id: "ds-card-hide", label: "Hide", onSelect() {} },
  { id: "ds-shelf-root", label: "Shelf", children: [{ id: "ds-edit", label: "Edit" }] },
];
const PLACED = [
  ...Array<null>(6).fill(null),
  "ds-separator",
  "ds-card-hide",
  "ds-shelf-root",
  null,
];
const REPORT: ClientPlacesReport = {
  build: null,
  unnamedBuild: true,
  reads: 0,
  records: 0,
  durationMs: 0,
  places: [],
};

function fakePlaces() {
  const listeners = new Set<() => void>();
  const read = vi.fn(async () => REPORT);
  let menu: GameMenu | null = null;
  const places: ClientPlaces = {
    quickAccess: null,
    quickAccessTabs: null,
    get gameMenu() {
      return menu;
    },
    read,
    report: () => REPORT,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  const found = (given: GameMenu) => {
    menu = given;
    for (const listener of listeners) listener();
  };
  return { places, read, found };
}

// The Home: a row of the plugin's with one card, and the client's recents row with two tiles.
function fakeHome() {
  document.body.innerHTML = `
    <div id="recents"><a data-appid="30"></a><a data-appid="20"></a></div>
    <div id="root"><div data-shelfid="s1"><div data-ds-card="game" data-appid="10" aria-label="Aurora Drift"></div></div></div>`;
  const byId = (id: string) => document.getElementById(id) ?? undefined;
  return {
    view: () => window,
    root: () => byId("root"),
    recents: () => byId("recents"),
    tile: (appId?: number) => document.querySelector(`[data-appid="${appId}"]`) as HTMLElement,
  };
}

interface Given {
  readonly world?: World;
  readonly where?: "modules" | "variables" | "none";
  readonly log?: typeof quietLog;
}

function portOver(options: Given = {}) {
  const world = options.world ?? gameMenuWorld();
  const { library, shown } = libraryOver(
    world,
    options.where === "variables" ? "variables" : "modules",
  );
  if (options.where === "none") Object.assign(library, { findModule: undefined });
  const { places, read, found } = fakePlaces();
  const apps = {
    GetAppOverviewByAppID: (appid: number) => ({ appid, display_name: "Aurora Drift" }),
  };
  const bound = appMenuPort(
    { library, places, apps, home: fakeHome(), rebuilt: () => () => {} },
    options.log ?? quietLog,
  );
  const asked: AppMenuContext[] = [];
  const provider = (context: AppMenuContext) => {
    asked.push(context);
    return ENTRIES;
  };
  return { world, library, shown, read, found, bound, asked, provider, port: bound.port };
}

const SNOOZE: readonly AppMenuEntry[] = [
  { id: "ds-day", label: "For a day", onSelect() {} },
  { id: "ds-week", label: "For a week", initial: true, disabled: false, onSelect() {} },
  { id: "ds-month", label: "For a month", onSelect() {} },
];

const ownIn = (list: readonly El[], key: string) => list.find((item) => item?.key === key);

/** The menu as the places reader gives it, with the class it met. */
const readMenu = (menu: unknown): GameMenu => ({
  menu,
  entry: MenuItem,
  submenu: MenuGroup,
  initialItem,
  topLevelOf: (output) => ({ list: output as unknown[], appId: 10, own: 0, others: 1 }),
});

const props = (menu: El) => menu.props as { overview: { appid: number }; ownerWindow: unknown };

describe("the App menu port", () => {
  it("puts the core's entries in each of the client's game menus, from the class the library finds", () => {
    const { port, provider, world, asked } = portOver();
    port.entries?.(provider);
    expect(keysOf(mountMenu(world).list())).toEqual(PLACED);
    expect(asked).toEqual([{ appId: 10 }]);
  });

  it("starts a submenu's focus on its initial entry, and leaves the first level as it is", () => {
    const { port, world } = portOver();
    port.entries?.(() => [
      { id: "ds-snooze", label: "Not now", initial: true, children: SNOOZE },
      { id: "ds-card-hide", label: "Hide", initial: true, onSelect() {} },
    ]);
    const list = mountMenu(world).list() as El[];
    const [snooze, hide] = ["ds-snooze", "ds-card-hide"].map((key) => ownIn(list, key));
    const children = snooze?.props.children as El[];
    const starts = children.map((child) => child.props.preferredFocus);
    expect(starts).toEqual([undefined, true, undefined]);
    expect(children[1]?.props).toMatchObject({ disabled: false });
    expect(snooze?.props).not.toHaveProperty("preferredFocus");
    expect(hide?.props).not.toHaveProperty("preferredFocus");
  });

  it("nests a shelf's submenus inside its own submenu, each level in the client's submenu", () => {
    const { port, world } = portOver();
    port.entries?.(() => [
      {
        id: "ds-shelf-root",
        label: "Shelf",
        children: [
          { id: "ds-mgmt", label: "Management", children: [{ id: "ds-edit", label: "Edit" }] },
          { id: "ds-display", label: "Display", children: [{ id: "ds-d-title", label: "Title" }] },
        ],
      },
    ]);
    const root = ownIn(mountMenu(world).list() as El[], "ds-shelf-root");
    const groups = root?.props.children as El[];
    expect(root?.type).toBe(MenuGroup);
    expect(groups.map((group) => [group?.key, group?.type])).toEqual([
      ["ds-mgmt", MenuGroup],
      ["ds-display", MenuGroup],
    ]);
    const leaves = groups.map((group) => group?.props.children as El);
    expect(leaves.map((leaf) => [leaf?.key, leaf?.type])).toEqual([
      ["ds-edit", MenuItem],
      ["ds-d-title", MenuItem],
    ]);
  });

  it("finds the class among the variables of the client's modules", () => {
    const { port, provider, world } = portOver({ where: "variables" });
    port.entries?.(provider);
    expect(keysOf(mountMenu(world).list())).toEqual(PLACED);
  });

  it("opens the client's game menu at the card, and its entries are the card's", () => {
    const { port, provider, world, shown, asked } = portOver();
    port.entries?.(provider);
    expect(port.openForCard?.(10, "s1", 3)).toBe(true);
    expect(shown).toHaveLength(1);
    expect(shown[0].anchor).toBe(document.querySelector('[data-ds-card][data-appid="10"]'));
    expect(shown[0].menu.type).toBe(world.renderer);
    expect(props(shown[0].menu)).toMatchObject({ overview: { appid: 10 }, ownerWindow: window });
    const menu = mountMenu(world);
    expect(keysOf(menu.list())).toEqual(PLACED);
    expect(asked).toEqual([{ appId: 10, card: { shelfId: "s1", index: 3 } }]);
  });

  it("places the entries once with two openings in a row", () => {
    const { port, provider, world } = portOver();
    port.entries?.(provider);
    port.openForCard?.(10, "s1", 0);
    const first = mountMenu(world);
    port.openForCard?.(10, "s1", 0);
    const second = mountMenu(world);
    first.forceGame();
    expect(keysOf(first.list())).toEqual(PLACED);
    expect(keysOf(second.list())).toEqual(PLACED);
  });

  it("answers false and draws nothing where the client's menu cannot be drawn, so the core opens its own", () => {
    const { port, provider, shown } = portOver({ where: "none" });
    port.entries?.(provider);
    expect(port.openForCard?.(10, "s1", 3)).toBe(false);
    expect(shown).toEqual([]);
  });

  it("answers false where the client's menu would take no entries, and without the core's entries", () => {
    const world = gameMenuWorld();
    Object.freeze(world.GameMenu.prototype);
    const frozen = portOver({ world });
    frozen.port.entries?.(frozen.provider);
    expect(frozen.port.openForCard?.(10, "s1", 3)).toBe(false);
    expect(frozen.shown).toEqual([]);

    const bare = portOver();
    expect(bare.port.openForCard?.(10, "s1", 3)).toBe(false);
    expect(bare.shown).toEqual([]);
  });

  it("takes the parts the places reader found over the library's", () => {
    const { port, provider, world, found } = portOver();
    port.entries?.(provider);
    found({
      menu: world.GameMenu,
      entry: MenuItem,
      submenu: MenuGroup,
      topLevelOf: () => null,
      initialItem,
    });
    expect(keysOf(mountMenu(world).list())).toEqual(PLACED.filter((key) => key === null));
    found({
      menu: world.GameMenu,
      entry: MenuItem,
      submenu: MenuGroup,
      initialItem,
      topLevelOf: (output) => {
        const parts = { entry: MenuItem, submenu: MenuGroup };
        if (!isGameMenuList(output, {}, parts)) return null;
        const list = output as unknown[];
        return { list, appId: 10, own: 0, others: list.length };
      },
    });
    expect(keysOf(mountMenu(world).list())).toEqual(PLACED);
  });

  it("keeps its entries in the open menu when the reader names a class derived from it", () => {
    const { port, provider, world, found } = portOver();
    class Drawn extends world.GameMenu {}
    port.entries?.(provider);
    const menu = mountMenu(world, {}, Drawn);
    found(readMenu(Drawn));
    menu.forceGame();
    expect(keysOf(menu.list())).toEqual(PLACED);
    menu.remountBody();
    expect(keysOf(menu.list())).toEqual(PLACED);
  });

  it("goes on to a derived class that draws its list without the one it derives from", () => {
    const { port, provider, world, found } = portOver();
    class Drawn extends world.GameMenu {
      override render() {
        return el(world.Menu, { children: topLevelList() });
      }
    }
    port.entries?.(provider);
    mountMenu(world);
    expect(keysOf(mountMenu(world, {}, Drawn).list())).not.toContain("ds-card-hide");
    found(readMenu(Drawn));
    expect(keysOf(mountMenu(world, {}, Drawn).list())).toEqual(PLACED);
  });

  it("says once in the log that the menu comes from the client's tree", () => {
    const info = vi.fn();
    const { found, world } = portOver({ log: { ...quietLog, info } });
    const menu = {
      menu: world.GameMenu,
      entry: MenuItem,
      submenu: MenuGroup,
      topLevelOf: () => null,
      initialItem,
    };
    found(menu);
    found(menu);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it("asks the places reader for one read once a game menu has mounted", async () => {
    const { port, provider, world, read, found } = portOver();
    port.entries?.(provider);
    mountMenu(world);
    mountMenu(world);
    await Promise.resolve();
    expect(read).toHaveBeenCalledTimes(1);
    found({
      menu: world.GameMenu,
      entry: MenuItem,
      submenu: MenuGroup,
      topLevelOf: () => null,
      initialItem,
    });
    mountMenu(world);
    await Promise.resolve();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("takes the entries back from the client's menus, and leaves nothing at the stop", () => {
    const { port, provider, world, bound } = portOver();
    const render = world.GameMenu.prototype.render;
    const back = port.entries?.(provider);
    back?.();
    expect(keysOf(mountMenu(world).list())).toEqual(PLACED.filter((key) => key === null));
    port.entries?.(provider);
    bound.stop();
    expect(world.GameMenu.prototype.render).toBe(render);
  });
});

function startOver(state: { holds: boolean; inUse: boolean }) {
  const heard = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    heard.add(listener);
    return () => void heard.delete(listener);
  };
  const recents = {
    inUse: () => state.inUse,
    menuApp: () => 20,
    shelf: () => "s9",
    games: () => [30, 20],
    subscribe,
  };
  const start = { copies: { holds: () => state.holds, subscribe }, features: { recents } };
  const tell = () => {
    for (const listener of [...heard]) listener();
  };
  return { start: start as unknown as CoreStart, tell };
}

const press = (target: Element) => {
  const event = new Event("vgp_onmenubutton", { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
};

describe("the menu button on the recents row showing a shelf", () => {
  it("opens the menu at the tile with the shelf and the game's place in it", () => {
    const { port, provider, bound, shown, world, asked } = portOver();
    port.entries?.(provider);
    const { start } = startOver({ holds: true, inUse: true });
    const stop = bound.follow(start);
    const tile = document.querySelector('#recents [data-appid="20"]') as Element;
    expect(press(tile)).toBe(true);
    expect(shown[0].anchor).toBe(tile);
    mountMenu(world, { appid: 20 });
    expect(asked).toEqual([{ appId: 20, card: { shelfId: "s9", index: 1 } }]);
    stop();
    expect(press(tile)).toBe(false);
  });

  it("leaves the press to the client where the client's menu cannot be drawn at the tile", () => {
    const { port, provider, bound, shown } = portOver({ where: "none" });
    port.entries?.(provider);
    bound.follow(startOver({ holds: true, inUse: true }).start);
    expect(press(document.querySelector('#recents [data-appid="20"]') as Element)).toBe(false);
    expect(shown).toEqual([]);
  });

  it("leaves the press to the client off the row, without the row in use or the menu held", () => {
    const { port, provider, bound, shown } = portOver();
    port.entries?.(provider);
    const state = { holds: true, inUse: false };
    const { start, tell } = startOver(state);
    bound.follow(start);
    const tile = document.querySelector('#recents [data-appid="20"]') as Element;
    expect(press(tile)).toBe(false);
    state.inUse = true;
    tell();
    expect(press(document.querySelector("[data-ds-card]") as Element)).toBe(false);
    state.holds = false;
    tell();
    expect(press(tile)).toBe(false);
    expect(shown).toEqual([]);
  });
});
