// Where the parts of the client's game menu come from: the places reader of the client's tree, on
// a client build it has read the menu on, then what the loader's library finds. Each part comes
// from the first source that has it.
import type { ClientPlaces } from "@open-gaming-tools/steam";
import { memberOf, methodOf } from "../shape";
import {
  appOfList,
  isGameMenuList,
  menuClassOf,
  propsAgree,
  rendererIn,
  type Search,
} from "./check";

export interface MenuParts {
  /** The client's game menu class, the very one it draws. */
  readonly menu?: unknown;
  /** The component that draws one app's game menu from the props a tile gives it. */
  readonly renderer?: unknown;
  readonly entry?: unknown;
  readonly submenu?: unknown;
  readonly separator?: unknown;
  /** Whether a candidate is a game menu's top-level list, given the props it was found under. */
  readonly check?: (candidate: unknown, props: unknown) => boolean;
  /** The app a game menu's top-level list is about. */
  readonly appOf?: (list: unknown) => number | undefined;
}

export interface PartsSource {
  current(): MenuParts;
  subscribe?(listener: () => void): () => void;
}

/** A part from the first source that has it. */
export function partOf<K extends keyof MenuParts>(
  sources: readonly PartsSource[],
  name: K,
): MenuParts[K] {
  return sources.map((source) => source.current()[name]).find((part) => part !== undefined);
}

/** The menu as the places reader found it while one showed. */
export function placesParts(places: ClientPlaces): PartsSource {
  return {
    current(): MenuParts {
      const menu = places.gameMenu;
      if (menu === null) return {};
      return {
        menu: menu.menu,
        entry: menu.entry,
        submenu: menu.submenu,
        check(candidate, props) {
          const found = menu.topLevelOf(candidate);
          return found !== null && found.list === candidate && propsAgree(found.appId, props);
        },
        appOf: (list) => menu.topLevelOf(list)?.appId,
      };
    },
    subscribe: (listener) => places.subscribe(listener),
  };
}

// A client that is still starting may not have loaded the menu yet: a few more looks, apart.
const LOOKS = 5;
const APART_MS = 3_000;

/** The menu as the loader's library finds it, and a look for it while it is not found. */
export function loaderParts(library: unknown, now: () => number = Date.now) {
  const search: Search = {
    modules: methodOf(library, "findModule"),
    variables: methodOf(library, "findVar"),
    render: methodOf(library, "fakeRenderComponent"),
  };
  const parts = { entry: memberOf(library, "MenuItem"), submenu: memberOf(library, "MenuGroup") };
  const lent: MenuParts = {
    ...parts,
    separator: memberOf(library, "MenuSeparator"),
    check: (candidate, props) => isGameMenuList(candidate, props, parts),
    appOf: (list) => appOfList(list, parts),
  };
  let found: MenuParts = {};
  let looks = 0;
  let last = Number.NEGATIVE_INFINITY;
  return {
    current: (): MenuParts => ({ ...lent, ...found }),
    look(): void {
      if (found.menu || looks >= LOOKS || now() - last < APART_MS) return;
      looks++;
      last = now();
      const renderer = rendererIn(search);
      const menu = menuClassOf(renderer, search);
      if (menu !== undefined) found = { renderer, menu };
    },
  };
}
