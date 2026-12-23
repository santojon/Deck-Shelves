import { describe, expect, it } from "vitest";
import { isGameMenuList } from "../../ports/app-menu/check";
import { removeOwn } from "../../ports/app-menu/items";
import { entryPlacer, type MenuEvent, type PlaceInputs } from "../../ports/app-menu/place";
import {
  el,
  entry,
  FRAGMENT,
  gameMenuWorld,
  keysOf,
  type Layout,
  MenuGroup,
  MenuItem,
  mountMenu,
  Separator,
  submenu,
  type World,
} from "./fake-game-menu";

const PARTS = { entry: MenuItem, submenu: MenuGroup };
const BLOCK = ["ds-separator", "ds-a", "ds-group"];
const before = (count: number) => Array<null>(count).fill(null);
// Six of the client's elements before its Properties slot, in a game menu with no one else's.
const PLACED = [...before(6), ...BLOCK, null];

const block = () => [entry("ds-a"), submenu([entry("ds-b")], "ds-group")];

function placed(given: Partial<PlaceInputs> = {}, world: World = gameMenuWorld()) {
  const events: MenuEvent[] = [];
  const asked: { list: unknown[]; props: unknown }[] = [];
  const inputs: PlaceInputs = {
    menu: world.GameMenu,
    check: (candidate, props) => isGameMenuList(candidate, props, PARTS),
    entries(list, props) {
      asked.push({ list, props });
      return block();
    },
    remove: removeOwn,
    separator: () => el(Separator, {}, "ds-separator"),
    events: (event) => events.push(event),
    ...given,
  };
  const attached = entryPlacer().attach(inputs);
  return {
    world,
    events,
    asked,
    attached,
    inputs,
    open: (layout?: Layout) => mountMenu(world, layout),
  };
}

const types = (events: readonly MenuEvent[]) => events.map((event) => event.type);
const last = (list: readonly unknown[]) => list.filter(Boolean).at(-1) as { type: unknown };

describe("the plugin's entries in the client's game menus", () => {
  it("go once, together, right before the Properties slot, from the first render", () => {
    const { open, asked } = placed();
    const menu = open({ installed: true });
    expect(keysOf(menu.list())).toEqual(PLACED);
    expect(last(menu.list()).type).toBe(FRAGMENT);
    expect(asked).toEqual([{ list: menu.list(), props: menu.game.props }]);
  });

  it("go in the menus of a game not installed, a shortcut and several presentations alike", () => {
    const { open } = placed();
    for (const layout of [{}, { appid: 4_241_608_999 }, { appid: 20, installed: true }])
      expect(keysOf(open(layout).list())).toEqual(PLACED);
  });

  it("stay once through updates of the menu and of its body", () => {
    const { open } = placed();
    const menu = open();
    for (let n = 0; n < 10; n++) menu.forceGame();
    expect(keysOf(menu.list())).toEqual(PLACED);
    menu.forceBoth();
    menu.forceBody();
    menu.forceBody();
    expect(keysOf(menu.list())).toEqual(PLACED);
  });

  it("stay through new props on a body that has no will-update", () => {
    const { open } = placed({}, gameMenuWorld({ newer: true }));
    const menu = open();
    menu.forceGame();
    expect(keysOf(menu.list())).toEqual(PLACED);
  });

  it("stay when the menu's body mounts again with a fresh list", () => {
    const { open } = placed();
    const menu = open();
    menu.remountBody();
    expect(keysOf(menu.list())).toEqual(PLACED);
    menu.forceGame();
    expect(keysOf(menu.list())).toEqual(PLACED);
  });

  it("are the latest the caller gives, and none when it gives none", () => {
    let given: unknown = block();
    const { open, events } = placed({ entries: () => given });
    const menu = open();
    given = [entry("ds-c")];
    menu.forceGame();
    expect(keysOf(menu.list())).toEqual([...before(6), "ds-separator", "ds-c", null]);
    for (const none of [[], undefined, "entries"]) {
      given = none;
      menu.forceGame();
      expect(keysOf(menu.list())).toEqual(before(7));
    }
    expect(types(events).filter((type) => type === "empty")).toHaveLength(3);
  });

  it("go last without a Properties slot, and after other parties' entries before it", () => {
    const { open } = placed();
    expect(keysOf(open({ locked: true }).list())).toEqual([...before(6), ...BLOCK]);
    const others = () => [
      entry("theirs"),
      el(FRAGMENT, { children: [el(Separator), entry()] }, "f"),
    ];
    const menu = open({ others, after: () => [entry("after")] });
    expect(keysOf(menu.list())).toEqual([...before(6), "theirs", "f", ...BLOCK, null, "after"]);
  });

  it("replace the plugin's elements a list already holds", () => {
    const { open } = placed();
    const stale = () => [entry("ds-a"), entry("ds-stale")];
    expect(keysOf(open({ after: stale }).list())).toEqual(PLACED);
  });

  it("leave other menus alone and never ask for their entries", () => {
    const { open, asked, events } = placed();
    const menu = open({ apps: 3 });
    expect(keysOf(menu.list())).toEqual(before(6));
    expect(asked).toEqual([]);
    expect(types(events)).toEqual(["attached", "rejected", "mounted"]);
  });

  it("keep the client's drawing going when a part of the caller throws", () => {
    const thrower = () => {
      throw new Error("no");
    };
    const parts = ["check", "entries", "remove", "separator", "events"] as const;
    for (const part of parts) {
      const { open } = placed({ [part]: thrower });
      const keys = keysOf(open().list());
      expect(keys.filter((key) => key?.startsWith("ds-"))).toEqual(part === "events" ? BLOCK : []);
    }
  });

  it("leave a list that takes no change as it is", () => {
    const { open, events } = placed();
    expect(keysOf(open({ frozen: true }).list())).toEqual(before(7));
    expect(types(events)).toContain("failed");
  });

  it("report each attachment, pass, mount and detachment in order", () => {
    let given: unknown = block();
    const { open, events, attached } = placed({ entries: () => given });
    open();
    open({ apps: 2 });
    given = [];
    open();
    open({ frozen: true });
    attached?.detach();
    expect(types(events)).toEqual([
      "attached",
      "placed",
      "mounted",
      "rejected",
      "mounted",
      "empty",
      "mounted",
      "failed",
      "mounted",
      "detached",
    ]);
    expect(events[1]).toMatchObject({ type: "placed", entries: 2 });
  });
});

describe("attaching to the game menu class", () => {
  it("happens once per class, and the second inputs go unused", () => {
    const world = gameMenuWorld();
    const placer = entryPlacer();
    let second = 0;
    const inputs: PlaceInputs = {
      menu: world.GameMenu,
      check: (candidate, props) => isGameMenuList(candidate, props, PARTS),
      entries: block,
      remove: removeOwn,
      separator: () => el(Separator, {}, "ds-separator"),
    };
    const first = placer.attach(inputs);
    const counting = () => {
      second++;
      return [];
    };
    expect(placer.attach({ ...inputs, entries: counting })).toBe(first);
    expect(keysOf(mountMenu(world).list())).toEqual(PLACED);
    expect(second).toBe(0);
  });

  it("fails, and changes nothing, on what is no class or lacks an input", () => {
    const world = gameMenuWorld();
    const render = world.GameMenu.prototype.render;
    const events: MenuEvent[] = [];
    const base = {
      check: () => true,
      entries: () => [],
      remove() {},
      events: (e: MenuEvent) => events.push(e),
    };
    for (const menu of [null, () => null, {}, class {}])
      expect(entryPlacer().attach({ ...base, menu })).toBeUndefined();
    const lacking = { ...base, menu: world.GameMenu, remove: undefined } as unknown as PlaceInputs;
    expect(entryPlacer().attach(lacking)).toBeUndefined();
    expect(world.GameMenu.prototype.render).toBe(render);
    expect(types(events)).toEqual(Array(5).fill("attach-failed"));
  });

  it("leaves a menu open before it as it was, and the next one gets the entries", () => {
    const world = gameMenuWorld();
    const earlier = mountMenu(world);
    const { open } = placed({}, world);
    earlier.forceGame();
    expect(keysOf(earlier.list())).toEqual(before(7));
    expect(keysOf(open().list())).toEqual(PLACED);
  });

  it("gives one block with two copies of the plugin attached", () => {
    const world = gameMenuWorld();
    placed({}, world);
    const { open } = placed({}, world);
    expect(keysOf(open().list())).toEqual(PLACED);
  });
});

describe("detaching", () => {
  it("puts back every slot, and no menu gets the entries after", () => {
    const world = gameMenuWorld();
    const game = { ...Object.getOwnPropertyDescriptors(world.GameMenu.prototype) };
    const body = { ...Object.getOwnPropertyDescriptors(world.MenuBody.prototype) };
    const { open, attached } = placed({}, world);
    const menu = open();
    attached?.detach();
    expect(Object.getOwnPropertyDescriptors(world.GameMenu.prototype)).toEqual(game);
    expect(Object.getOwnPropertyDescriptors(world.MenuBody.prototype)).toEqual(body);
    menu.forceGame();
    expect(keysOf(menu.list())).toEqual(before(7));
    expect(keysOf(open().list())).toEqual(before(7));
  });

  it("leaves another party's wrapper in place and working", () => {
    const world = gameMenuWorld();
    const { open, attached } = placed({}, world);
    const prototype = world.GameMenu.prototype as { render(this: unknown): unknown };
    const ours = prototype.render;
    const theirs = function render(this: unknown) {
      return ours.call(this);
    };
    prototype.render = theirs;
    attached?.detach();
    expect(prototype.render).toBe(theirs);
    expect(keysOf(open().list())).toEqual(before(7));
  });

  it("skips its own earlier wrapper that another party put back", () => {
    const world = gameMenuWorld();
    const placer = entryPlacer();
    const inputs = { ...placed({}, gameMenuWorld()).inputs, menu: world.GameMenu };
    const prototype = world.GameMenu.prototype as { render(this: unknown): unknown };
    const original = prototype.render;
    const first = placer.attach(inputs);
    const ours = prototype.render;
    prototype.render = function render(this: unknown) {
      return ours.call(this);
    };
    first?.detach();
    prototype.render = ours;
    placer.attach(inputs)?.detach();
    expect(prototype.render).toBe(original);
  });

  it("does nothing the second time, and a new attachment works as the first", () => {
    const world = gameMenuWorld();
    const { attached } = placed({}, world);
    attached?.detach();
    expect(() => attached?.detach()).not.toThrow();
    const { open } = placed({}, world);
    expect(keysOf(open().list())).toEqual(PLACED);
  });
});
