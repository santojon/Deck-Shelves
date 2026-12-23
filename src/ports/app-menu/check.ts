// The client's game menu through the loader's library: the small component that draws one app's
// menu, found by its shape among the client's modules, and the class it draws (one render outside
// the client's tree); a game menu's top-level list is told by the steam package's reading of one.
import { appOfOverview, GAME_MENU_PROPS, topLevelListOf } from "@open-gaming-tools/steam/engine";
import { isObject, memberOf } from "../shape";
import { isOwn } from "./items";

/** What the loader's library lends for the search, each one when it has it. */
export interface Search {
  /** Offers the client's modules to a filter until it answers true. */
  readonly modules?: (filter: (module: unknown) => boolean) => unknown;
  /** Offers the variables of the client's modules the same way. */
  readonly variables?: (filter: (value: unknown) => boolean) => unknown;
  /** Runs a component once outside React and answers what it draws. */
  readonly render?: (component: unknown) => unknown;
}

/** The client's entry and submenu components, which the check tells a list's elements by. */
export interface ListParts {
  readonly entry: unknown;
  readonly submenu: unknown;
}

// The component is short, and draws the class with these two props of its own.
const SOURCE_MOST = 300;
const OWN_PROPS = ["navigator:", "instance:"];

// One parameter, a plain function (its prototype writable and holding only its constructor), and
// nothing of its own.
function plainWithOneParameter(value: unknown): value is (props: unknown) => unknown {
  if (typeof value !== "function" || value.length !== 1) return false;
  const prototype = Object.getOwnPropertyDescriptor(value, "prototype");
  if (!prototype?.writable || !isObject(prototype.value)) return false;
  const names = Object.getOwnPropertyNames(prototype.value);
  return names.length === 1 && names[0] === "constructor" && Object.keys(value).length === 0;
}

function isRenderer(value: unknown): boolean {
  if (!plainWithOneParameter(value)) return false;
  const source = Function.prototype.toString.call(value);
  return source.length <= SOURCE_MOST && OWN_PROPS.every((name) => source.includes(name));
}

interface Scan {
  readonly found: Set<unknown>;
  failed: boolean;
}

const take = (scan: Scan, value: unknown) => {
  if (isRenderer(value)) scan.found.add(value);
};

// A module that is a function is looked at itself; any other, member by member.
function takeModule(scan: Scan, module: unknown): void {
  if (typeof module === "function") take(scan, module);
  else if (isObject(module)) for (const name of Object.keys(module)) take(scan, module[name]);
}

// A read that throws, or a second component, settles the search: it answers nothing.
function filter(scan: Scan, look: (value: unknown) => void) {
  return (value: unknown): boolean => {
    try {
      look(value);
    } catch {
      scan.failed = true;
    }
    return scan.failed || scan.found.size > 1;
  };
}

function scanned(modules: NonNullable<Search["modules"]>, variables: Search["variables"]): Scan {
  const scan: Scan = { found: new Set(), failed: false };
  modules(filter(scan, (module) => takeModule(scan, module)));
  if (!scan.failed && scan.found.size === 0)
    variables?.(filter(scan, (value) => take(scan, value)));
  return scan;
}

/** The component that draws one app's game menu: the only one of its shape, else undefined. */
export function rendererIn(search: Search): unknown {
  if (!search.modules) return undefined;
  try {
    const scan = scanned(search.modules, search.variables);
    return !scan.failed && scan.found.size === 1 ? [...scan.found][0] : undefined;
  } catch {
    return undefined;
  }
}

/** A class component: a function whose prototype has a render. */
export const isClass = (value: unknown): boolean =>
  typeof value === "function" && typeof memberOf(value.prototype, "render") === "function";

/** The class the component draws, from one render of it, or undefined. */
export function menuClassOf(renderer: unknown, search: Search): unknown {
  if (renderer === undefined || !search.render) return undefined;
  try {
    const type = memberOf(search.render(renderer), "type");
    return isClass(type) ? type : undefined;
  } catch {
    return undefined;
  }
}

/** The apps a props object names: its overview's, or the one item of its app list's. */
interface Named {
  readonly apps: Set<number>;
  several: boolean;
}

function name(named: Named, props: unknown): void {
  const overview = appOfOverview(memberOf(props, GAME_MENU_PROPS.overview));
  if (overview !== null) named.apps.add(overview);
  const apps = memberOf(props, GAME_MENU_PROPS.apps);
  if (!Array.isArray(apps)) return;
  if (apps.length > 1) named.several = true;
  const single = appOfOverview(apps[0]);
  if (apps.length === 1 && single !== null) named.apps.add(single);
}

/** The app a game menu's top-level list is about, or undefined when the list is none. */
export function appOfList(list: unknown, parts: ListParts): number | undefined {
  const found = Array.isArray(list) ? topLevelListOf(list, parts, GAME_MENU_PROPS, isOwn) : null;
  return found && found.list === list ? found.appId : undefined;
}

/** The props a list was found under may confirm its app, never name another or several. */
export function propsAgree(app: number, props: unknown): boolean {
  const named: Named = { apps: new Set(), several: false };
  name(named, props);
  return !named.several && [...named.apps].every((other) => other === app);
}

/** Whether a candidate is a game menu's top-level list, given the props it was found under. */
export function isGameMenuList(candidate: unknown, props: unknown, parts: ListParts): boolean {
  try {
    const app = appOfList(candidate, parts);
    return app !== undefined && propsAgree(app, props);
  } catch {
    return false;
  }
}
