// The client's recents row drawn with other games: a patch on the Home's route reaches the Home's
// component and through it the row's, each wrapped once, and the row's output is drawn inside a
// shell that shows the content. A row mounted before the patch stays the client's until remounted.
import { createElement, isValidElement, type ReactNode, useLayoutEffect, useReducer } from "react";
import { tried } from "../../client/values";
import { isObject, memberOf, methodOf } from "../shape";
import {
  findElement,
  HOME_DEPTH,
  isHome,
  isRow,
  isTileList,
  type Node,
  propsOf,
  ROUTE_DEPTH,
  ROW_DEPTH,
  relayOf,
  rowShowing,
} from "./tree";

const HOME_PATH = "/library/home";
// Shared by every copy of this line in the client session; the newest that installed is in charge.
const REGISTRY = Symbol.for("deck-shelves/recents-row");
const DETAIL_MAX = 120;

const ROUTE_MISS = "Home route element not recognised";
const HOME_UNPATCHED = "Home component could not be wrapped";
const HOME_MISS = "Home rendered without the recents row";
const ROW_UNPATCHED = "Recents row component could not be wrapped";
const ROW_MISS = "Recents row output lacks the tile list or the heading";
const ROW_UNREACHABLE = "Recents row is on screen but cannot be rendered again";

/** What the row shows in place of the client's games. */
export interface RowContent {
  readonly appIds: readonly number[];
  readonly title: string;
  readonly largeFirstTile: boolean;
}

export type RowReport =
  | { readonly kind: "applied" }
  | { readonly kind: "not-found" | "error"; readonly detail: string };

export interface RowHooks {
  /** The content now, or none for the client's own row. It may throw. */
  content(): RowContent | undefined;
  /** A tile of the shown games took the focus. */
  focused(appId: number): void;
  report(report: RowReport): void;
}

export interface RowSources {
  /** The loader's router hook, which patches a route's element. */
  readonly routerHook: unknown;
  /** Gives the loader's helper that wraps a function held in an object's property, asked only
   *  where the edition's own wrapper does not wrap. */
  readonly lentWrap: () => unknown;
  /** The client's global object. */
  readonly scope: object;
}

export interface RowPatch {
  /** Draws the row again; false when none is on screen or this copy is not in charge. */
  render(): boolean;
  uninstall(): void;
}

type Handler = (args: unknown[], output: unknown) => unknown;
type Wrap = (holder: object, key: string, handler: Handler) => unknown;
type Draw = (output: unknown) => unknown;
type Props = Readonly<Record<string, unknown>>;

interface Owner {
  readonly home: Draw;
  readonly row: Draw;
}

interface Slot {
  readonly holder: object;
  readonly original: unknown;
  readonly wrapper: unknown;
  readonly undo: unknown;
}

interface Registry {
  owner: Owner | undefined;
  readonly shells: Set<() => void>;
  /** The components that carry a wrapper of this line, from any copy. */
  readonly wrapped: WeakSet<object>;
  readonly slots: Slot[];
}

interface Inputs {
  readonly from: unknown;
  readonly games: readonly number[];
  readonly relay: unknown;
}

interface State {
  readonly from: RowSources;
  readonly wrap: Wrap;
  readonly hooks: RowHooks;
  readonly owner: Owner;
  readonly homeHandler: Handler;
  readonly rowHandler: Handler;
  readonly probes: WeakMap<object, unknown>;
  readonly artKeys: WeakMap<readonly number[], string>;
  readonly routePatch: (props: unknown) => unknown;
  registered: unknown;
  rowType: unknown;
  unreachable: boolean;
  active: boolean;
  last: Inputs | undefined;
}

/** One read of the content per render: a throw is kept, for the renders that report it. */
interface Read {
  readonly content?: RowContent;
  readonly failed?: unknown;
}

const isRegistry = (value: unknown): value is Registry =>
  memberOf(value, "shells") instanceof Set &&
  memberOf(value, "wrapped") instanceof WeakSet &&
  Array.isArray(memberOf(value, "slots"));

function registryOf(scope: object): Registry | undefined {
  const found: unknown = Reflect.get(scope, REGISTRY);
  return isRegistry(found) ? found : undefined;
}

function madeRegistry(scope: object): Registry {
  const made: Registry = { owner: undefined, shells: new Set(), wrapped: new WeakSet(), slots: [] };
  Reflect.set(scope, REGISTRY, made);
  return made;
}

const isActive = (state: State) =>
  state.active && registryOf(state.from.scope)?.owner === state.owner;

function redrawAll(registry: Registry): void {
  for (const redraw of Array.from(registry.shells)) tried(redraw);
}

function report(state: State, value: RowReport): void {
  if (isActive(state)) tried(() => state.hooks.report(value));
}

const notFound = (detail: string): RowReport => ({ kind: "not-found", detail });

function failure(error: unknown): RowReport {
  const message = error instanceof Error ? error.message : String(error);
  return { kind: "error", detail: (message || "Unexpected error").slice(0, DETAIL_MAX) };
}

function readOnce(state: State): () => Read {
  let read: Read | undefined;
  return () => {
    if (read) return read;
    try {
      read = { content: state.hooks.content() };
    } catch (failed) {
      read = { failed: failed ?? "Unexpected error" };
    }
    return read;
  };
}

// Reported only while the row is to show something.
function missed(state: State, read: () => Read, detail: string): void {
  if (read().content) report(state, notFound(detail));
}

// The patch's own work during a render: what it throws leaves the client's output as it was.
function guardedWork(state: State, read: () => Read, work: () => void): void {
  try {
    work();
  } catch (error) {
    if (read().content) report(state, failure(error));
  }
}

// A component that carries this line's wrapper, from any copy, is not wrapped again.
function wrapOnce(state: State, holder: unknown, handler: Handler): boolean {
  const registry = registryOf(state.from.scope);
  if (!registry || !isObject(holder)) return false;
  if (registry.wrapped.has(holder)) return true;
  const original = holder.type;
  const undo = tried(() => state.wrap(holder, "type", handler));
  const wrapper = memberOf(holder, "type");
  if (typeof wrapper !== "function" || wrapper === original) return false;
  registry.slots.push({ holder, original, wrapper, undo });
  registry.wrapped.add(holder);
  return true;
}

// A component under another party's wrapper keeps this one, which then only passes through.
function putBack(registry: Registry, slot: Slot): void {
  const { holder, wrapper } = slot;
  if (memberOf(holder, "type") !== wrapper) return;
  tried(() => methodOf(slot.undo, "unpatch")?.());
  if (memberOf(holder, "type") === wrapper && !Reflect.set(holder, "type", slot.original)) return;
  registry.wrapped.delete(holder);
}

// The wrappers draw through the copy in charge now, so an older copy's wrapper serves a newer one.
function homeHandler(scope: object): Handler {
  return (_args, output) => tried(() => registryOf(scope)?.owner?.home(output) ?? output) ?? output;
}

function shellOf(scope: object) {
  return function RecentsRowShell(props: { readonly children?: unknown }): ReactNode {
    const [, redraw] = useReducer((count: number) => count + 1, 0);
    useLayoutEffect(() => {
      const shells = registryOf(scope)?.shells;
      shells?.add(redraw);
      return () => void shells?.delete(redraw);
    }, []);
    const output = props.children ?? null;
    return (tried(() => registryOf(scope)?.owner?.row(output) ?? output) ?? output) as ReactNode;
  };
}

// Always the same shell for one wrapper, so a mounted row never changes its child's type.
function rowHandler(scope: object): Handler {
  const shell = shellOf(scope);
  return (_args, output) => createElement(shell, { children: output });
}

function probeHome(state: State, read: () => Read, output: unknown): void {
  const home = findElement(output, isHome, ROUTE_DEPTH);
  if (home && wrapOnce(state, home.type, state.homeHandler)) return;
  missed(state, read, home ? HOME_UNPATCHED : ROUTE_MISS);
}

function onProbe(state: State, output: unknown): unknown {
  if (!isActive(state)) return output;
  const read = readOnce(state);
  guardedWork(state, read, () => probeHome(state, read, output));
  return output;
}

const isFunctionComponent = (type: unknown): type is (...args: unknown[]) => unknown =>
  typeof type === "function" && !memberOf(memberOf(type, "prototype"), "isReactComponent");

// A loader may hand over its own component around the client's: what that one draws is looked at.
function probeFor(state: State, type: (...args: unknown[]) => unknown): unknown {
  const known = state.probes.get(type);
  if (known) return known;
  const holder = { type };
  tried(() => state.wrap(holder, "type", (_args, output) => onProbe(state, output)));
  if (typeof holder.type !== "function" || holder.type === type) return undefined;
  state.probes.set(type, holder.type);
  return holder.type;
}

function probed(state: State, node: unknown): unknown {
  if (!isValidElement<Props>(node) || !isFunctionComponent(node.type)) return undefined;
  const probe = probeFor(state, node.type);
  return probe ? { ...node, type: probe } : undefined;
}

function routed(state: State, read: () => Read, children: unknown): unknown {
  const home = findElement(children, isHome, ROUTE_DEPTH);
  if (home && !wrapOnce(state, home.type, state.homeHandler)) missed(state, read, HOME_UNPATCHED);
  if (home) return children;
  const probe = probed(state, children);
  if (probe === undefined) missed(state, read, ROUTE_MISS);
  return probe ?? children;
}

// A route pass hands back a props object: the one it got, or a copy with its children replaced.
function onRoute(state: State, props: unknown): unknown {
  if (!isActive(state) || !isObject(props)) return props;
  const read = readOnce(state);
  let children = props.children;
  guardedWork(state, read, () => {
    children = routed(state, read, props.children);
  });
  return children === props.children ? props : { ...props, children };
}

const isRowOf = (state: State) => (node: Node) => node.type === state.rowType || isRow(node);

function homeReport(state: State, read: Read, row: Node | undefined): RowReport | undefined {
  if (read.failed !== undefined) return failure(read.failed);
  if (!read.content) return undefined;
  if (!row) return notFound(HOME_MISS);
  return state.unreachable ? notFound(ROW_UNPATCHED) : undefined;
}

function homeRendered(state: State, read: () => Read, output: unknown): void {
  const row = findElement(output, isRowOf(state), HOME_DEPTH);
  if (row) {
    state.rowType = row.type;
    state.unreachable = !wrapOnce(state, row.type, state.rowHandler);
  }
  const found = homeReport(state, read(), row);
  if (found) report(state, found);
}

function onHome(state: State, output: unknown): unknown {
  if (!isActive(state)) return output;
  const read = readOnce(state);
  guardedWork(state, read, () => homeRendered(state, read, output));
  return output;
}

const sameIds = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((id, at) => b[at] === id);

function focusedIn(state: State) {
  return (appId: number) => {
    if (isActive(state)) tried(() => state.hooks.focused(appId));
  };
}

// The games stay one list while the content does, and the relay one while the client's callback
// does too, so the list and the art take the same inputs across renders.
function inputsOf(state: State, from: unknown, appIds: readonly number[]): Inputs {
  const ids = Array.from(new Set(appIds));
  const last = state.last;
  const games = last && sameIds(last.games, ids) ? last.games : ids;
  if (last && last.from === from && last.games === games) return last;
  state.last = { from, games, relay: relayOf(from, games, focusedIn(state)) };
  return state.last;
}

function artKeyOf(state: State, games: readonly number[]): string {
  const known = state.artKeys.get(games);
  if (known) return known;
  const key = `ds-art-${Math.random().toString(36).slice(2)}`;
  state.artKeys.set(games, key);
  return key;
}

function showing(state: State, output: unknown, content: RowContent): unknown {
  const list = findElement(output, isTileList, ROW_DEPTH);
  if (!list) return undefined;
  const { games, relay } = inputsOf(state, propsOf(list).onItemFocus, content.appIds);
  return rowShowing(output, list, {
    games,
    relay,
    large: content.largeFirstTile === true,
    title: content.title,
    artKey: artKeyOf(state, games),
  });
}

function drawn(state: State, output: unknown, content: RowContent): unknown {
  let next: unknown;
  try {
    next = showing(state, output, content);
  } catch (error) {
    report(state, failure(error));
    return output;
  }
  report(state, next === undefined ? notFound(ROW_MISS) : { kind: "applied" });
  return next ?? output;
}

function onRow(state: State, output: unknown): unknown {
  if (!isActive(state)) return output;
  const read = readOnce(state)();
  if (read.failed !== undefined) report(state, failure(read.failed));
  return read.content ? drawn(state, output, read.content) : output;
}

function render(state: State): boolean {
  if (!isActive(state)) return false;
  const registry = registryOf(state.from.scope);
  if (registry && registry.shells.size > 0) {
    redrawAll(registry);
    return true;
  }
  if (state.unreachable) missed(state, readOnce(state), ROW_UNREACHABLE);
  return false;
}

// A copy that is no longer in charge leaves the wrappers to the one that is.
function uninstall(state: State): void {
  if (!state.active) return;
  state.active = false;
  state.last = undefined;
  tried(() => methodOf(state.from.routerHook, "removePatch")?.(HOME_PATH, state.registered));
  const registry = registryOf(state.from.scope);
  if (!registry || registry.owner !== state.owner) return;
  for (const slot of registry.slots.splice(0)) putBack(registry, slot);
  registry.owner = undefined;
  redrawAll(registry);
}

function wrapOf(wrap: unknown): Wrap | undefined {
  if (typeof wrap !== "function") return undefined;
  return (holder, key, handler) => Reflect.apply(wrap, undefined, [holder, key, handler]);
}

// The function in the property is called as it was, and what it draws goes through the handler.
// Its own fields go along, so the client reads the same component.
function ownWrap(holder: object, key: string, handler: Handler): unknown {
  const original: unknown = Reflect.get(holder, key);
  if (typeof original !== "function") return undefined;
  const wrapper = (...args: unknown[]) => handler(args, Reflect.apply(original, undefined, args));
  Object.assign(wrapper, original);
  Reflect.set(holder, key, wrapper);
  return {
    unpatch: () => Reflect.get(holder, key) === wrapper && Reflect.set(holder, key, original),
  };
}

// The helper is tried on an object of the patch's own before anything of the client's.
function canWrap(wrap: Wrap): boolean {
  const original = () => null;
  const holder = { type: original };
  const undo = tried(() => wrap(holder, "type", (_args, output) => output));
  const wrapped = typeof holder.type === "function" && holder.type !== original;
  tried(() => methodOf(undo, "unpatch")?.());
  return wrapped;
}

// The first wrapper that wraps: the edition's own, then the loader's helper.
function wrapperOf(from: Pick<RowSources, "lentWrap">): Wrap | undefined {
  if (canWrap(ownWrap)) return ownWrap;
  const lent = wrapOf(tried(from.lentWrap));
  return lent && canWrap(lent) ? lent : undefined;
}

/** Whether the patch has what it needs: the loader's route patches and a wrapper that wraps. */
export function rowPatchPossible(from: Omit<RowSources, "scope">): boolean {
  return (
    wrapperOf(from) !== undefined &&
    typeof memberOf(from.routerHook, "addPatch") === "function" &&
    typeof memberOf(from.routerHook, "removePatch") === "function"
  );
}

function stateOf(from: RowSources, wrap: Wrap, hooks: RowHooks): State {
  const state: State = {
    from,
    wrap,
    hooks,
    owner: { home: (output) => onHome(state, output), row: (output) => onRow(state, output) },
    homeHandler: homeHandler(from.scope),
    rowHandler: rowHandler(from.scope),
    probes: new WeakMap(),
    artKeys: new WeakMap(),
    routePatch: (props) => onRoute(state, props),
    registered: undefined,
    rowType: undefined,
    unreachable: false,
    active: true,
    last: undefined,
  };
  state.registered = state.routePatch;
  return state;
}

function added(state: State): boolean {
  const hook = state.from.routerHook;
  try {
    const answer = methodOf(hook, "addPatch")?.(HOME_PATH, state.routePatch);
    if (typeof answer === "function") state.registered = answer;
    return true;
  } catch {
    tried(() => methodOf(hook, "removePatch")?.(HOME_PATH, state.routePatch));
    return false;
  }
}

// The registry made for a patch the router refused goes with it.
function registered(state: State): Registry | undefined {
  const { scope } = state.from;
  const before = registryOf(scope);
  const registry = before ?? madeRegistry(scope);
  if (added(state)) return registry;
  if (!before) Reflect.deleteProperty(scope, REGISTRY);
  return undefined;
}

/** Installs the patch, or answers undefined when the loader does not give what it needs. */
export function installRowPatch(from: RowSources, hooks: RowHooks): RowPatch | undefined {
  const wrap = wrapperOf(from);
  if (!wrap || !rowPatchPossible(from)) return undefined;
  const state = stateOf(from, wrap, hooks);
  const registry = registered(state);
  if (!registry) return undefined;
  registry.owner = state.owner;
  redrawAll(registry);
  return { render: () => render(state), uninstall: () => uninstall(state) };
}
