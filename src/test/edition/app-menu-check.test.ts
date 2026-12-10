import { describe, expect, it, vi } from "vitest";
import { isGameMenuList, menuClassOf, rendererIn, type Search } from "../../ports/app-menu/check";
import {
  AppsEntry,
  el,
  entry,
  gameMenuWorld,
  MenuGroup,
  MenuItem,
  type Props,
  properties,
  submenu,
  topLevelList,
} from "./fake-game-menu";

const PARTS = { entry: MenuItem, submenu: MenuGroup };
const overview = (appid: number) => ({ appid });

// Shapes that each miss one thing the menu's component has.
const DECOYS: unknown[] = [
  (a: unknown, b: unknown) => [a, b],
  (props: unknown) => props,
  function plain(props: unknown) {
    return props;
  },
  function onlyOne(props: unknown) {
    return { navigator: props };
  },
  Object.assign(
    function withMember(props: unknown) {
      return { navigator: props, instance: props };
    },
    { member: 1 },
  ),
  class Drawn {
    render() {
      return null;
    }
  },
  { navigator: 1, instance: 2 },
  "navigator: instance:",
  42,
];

const decoys = Object.fromEntries(DECOYS.map((decoy, at) => [`d${at}`, decoy]));

function searchOver(modules: unknown[], variables: unknown[] = [], render = vi.fn()) {
  const offered: unknown[] = [];
  const offer = (filter: (module: unknown) => boolean) => (module: unknown) => {
    offered.push(module);
    return filter(module);
  };
  const search: Search = {
    modules: (filter) => modules.find(offer(filter)),
    variables: (filter) => variables.find(filter),
    render,
  };
  return { search, offered, render };
}

const drawing = () => vi.fn((component: unknown) => (component as (p: Props) => unknown)({}));

describe("the game menu's component and class", () => {
  it("finds the class through one render of the only component of its shape", () => {
    const world = gameMenuWorld();
    const render = drawing();
    const modules = [decoys, { renderer: world.renderer }, { other: DECOYS[0] }];
    const { search, offered } = searchOver(modules, [], render);
    const renderer = rendererIn(search);
    expect(renderer).toBe(world.renderer);
    expect(offered).toHaveLength(3);
    expect(menuClassOf(renderer, search)).toBe(world.GameMenu);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("takes decoys for nothing", () => {
    const { search } = searchOver([decoys, ...DECOYS]);
    expect(rendererIn(search)).toBeUndefined();
  });

  it("looks among the modules' variables only when no module has it", () => {
    const world = gameMenuWorld();
    const variables = vi.fn(() => undefined);
    const inModules = searchOver([{ renderer: world.renderer }]);
    expect(rendererIn({ ...inModules.search, variables })).toBe(world.renderer);
    expect(variables).not.toHaveBeenCalled();
    const inVariables = searchOver([{}], [DECOYS[0], world.renderer, world.renderer]);
    expect(rendererIn(inVariables.search)).toBe(world.renderer);
  });

  it("answers nothing for two components, and stops looking at the second", () => {
    const one = gameMenuWorld();
    const two = gameMenuWorld();
    const { search, offered } = searchOver([{ a: one.renderer }, { b: two.renderer }, { c: 1 }]);
    expect(rendererIn(search)).toBeUndefined();
    expect(offered).toHaveLength(2);
    expect(rendererIn(searchOver([{}], [one.renderer, two.renderer]).search)).toBeUndefined();
  });

  it("answers nothing on a read that throws, without looking further", () => {
    const world = gameMenuWorld();
    const throwing = Object.defineProperty({}, "x", {
      enumerable: true,
      get() {
        throw new Error("no");
      },
    });
    const { search, offered } = searchOver([throwing, { renderer: world.renderer }]);
    expect(rendererIn(search)).toBeUndefined();
    expect(offered).toHaveLength(1);
  });

  it("answers nothing without the module search, or when it throws", () => {
    const world = gameMenuWorld();
    expect(rendererIn({ variables: () => world.renderer })).toBeUndefined();
    const modules = () => {
      throw new Error("no");
    };
    expect(rendererIn({ modules })).toBeUndefined();
  });

  it("answers no class unless the render gives a class with a render of its own", () => {
    const world = gameMenuWorld();
    const answers = [undefined, "text", { type: "div" }, { type: () => null }, { type: class {} }];
    for (const answer of answers)
      expect(menuClassOf(world.renderer, { render: () => answer })).toBeUndefined();
    expect(menuClassOf(world.renderer, {})).toBeUndefined();
    const throwing = () => {
      throw new Error("no");
    };
    expect(menuClassOf(world.renderer, { render: throwing })).toBeUndefined();
  });

  it("keeps nothing between two looks", () => {
    const one = gameMenuWorld();
    const two = gameMenuWorld();
    expect(rendererIn(searchOver([{ r: one.renderer }]).search)).toBe(one.renderer);
    expect(rendererIn(searchOver([{ r: two.renderer }]).search)).toBe(two.renderer);
    expect(rendererIn(searchOver([{}]).search)).toBeUndefined();
  });
});

const check = (candidate: unknown, props: unknown = {}) => isGameMenuList(candidate, props, PARTS);
const ours = () => [entry("ds-card-hide"), submenu([entry("ds-x")], "ds-shelf-root")];

describe("the check of a game menu's top-level list", () => {
  it("takes the lists of an installed game, one not installed and a shortcut, in every context", () => {
    const shortcut = 4_241_608_999;
    for (const layout of [{ installed: true }, {}, { appid: shortcut }]) {
      const list = Object.freeze(topLevelList(layout));
      const app = layout.appid ?? 10;
      expect(check(list, { overview: overview(app), navigator: {} })).toBe(true);
      expect(check(list, { label: "title", labelId: "x" })).toBe(true);
      expect(check(list)).toBe(true);
    }
  });

  it("takes a list with other parties' entries and the plugin's own", () => {
    const others = () => [entry("their-entry"), submenu([submenu([])], "their-group")];
    expect(check([...topLevelList({ others }), ...ours()], { overview: overview(10) })).toBe(true);
  });

  it("takes no submenu list, container, collection menu or menu of the plugin's own", () => {
    const list = topLevelList();
    const manage = [entry(), el(AppsEntry, { rgApps: [overview(10)] })];
    const collection = [false, entry(), entry()];
    const own = [entry("play"), entry("details"), ...ours()];
    for (const candidate of [[entry("add-1")], manage, [list, el("div")], collection, own])
      expect(check(candidate, { overview: overview(10) })).toBe(false);
    expect(check(list)).toBe(true);
  });

  it("takes no menu of several apps, or one another app's props or id name", () => {
    expect(check(topLevelList({ apps: 3 }))).toBe(false);
    const list = topLevelList({ appid: 10 });
    expect(check(list, { overview: overview(20) })).toBe(false);
    expect(check(list, { rgApps: [overview(10), overview(20)] })).toBe(false);
    expect(check(list, { overview: overview(0) })).toBe(true);
  });

  it("needs the list itself to name its app", () => {
    const list = topLevelList().filter((item) => (item as { type?: unknown })?.type !== AppsEntry);
    expect(check(list, { overview: overview(10) })).toBe(false);
    expect(check([entry(null), submenu([]), el(MenuItem, { app: overview(10), appid: 10 })])).toBe(
      false,
    );
  });

  it("takes up to 64 elements of the list's own, the plugin's and the empty slots not counted", () => {
    const padded = (size: number) => {
      const list = topLevelList({ locked: true });
      while (list.filter(Boolean).length < size) list.push(entry());
      return list;
    };
    expect(check(padded(64))).toBe(true);
    expect(check([...padded(64), ...ours(), ...ours()])).toBe(true);
    expect(check(padded(65))).toBe(false);
  });

  it("answers no without two distinct menu components", () => {
    const list = topLevelList();
    expect(isGameMenuList(list, {}, { entry: MenuItem, submenu: MenuItem })).toBe(false);
    expect(isGameMenuList(list, {}, { entry: undefined, submenu: MenuGroup })).toBe(false);
    expect(isGameMenuList(list, {}, { entry: MenuItem, submenu: undefined })).toBe(false);
  });

  it("answers no, without throwing, on values it cannot read", () => {
    const throwing = Object.defineProperty(el(MenuItem), "type", {
      get() {
        throw new Error("no");
      },
    });
    expect(check([...topLevelList(), throwing])).toBe(false);
    for (const value of [undefined, null, "list", 1, [], [null], { length: 1 }, entry()])
      expect(check(value)).toBe(false);
  });

  it("gives the same answer with the plugin's elements carrying another app", () => {
    const named = el(MenuItem, { overview: overview(99) }, "ds-named");
    const list = topLevelList();
    expect(check([...list, named, el(AppsEntry, { rgApps: [1, 2] }, "ds-apps")])).toBe(check(list));
    expect(check(properties() as unknown)).toBe(false);
  });
});
