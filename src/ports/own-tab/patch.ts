// How the entry reaches the lists the client builds: the root's function and the views' inner
// functions are wrapped, each wrapper the same object for the whole installation, so the client
// never mounts its panel again because of it. Uninstalling puts back what still holds one.
import { tried } from "../../client/values";
import { isObject, memberOf } from "../shape";
import { adaptRootOutput, badgeOf, prepareElements, removeOwnEntries } from "./entry";
import { type Located, listBelow, rootElementsIn, walkBelow } from "./locate";
import { type Badge, type Fn, reportError, reportOnce, type Tab, within } from "./state";

// What every copy of this line wrapped, by wrapper, on the client's global object: a copy wraps
// what the client had, never another copy's wrapper.
const WRAPPED = Symbol.for("deck-shelves/own-tab-wrapped");
const HOPS = 16;

function wrappedOf(scope: object): WeakMap<Fn, Fn> {
  const held: unknown = Reflect.get(scope, WRAPPED);
  if (held instanceof WeakMap) return held;
  const made = new WeakMap<Fn, Fn>();
  tried(() => Reflect.set(scope, WRAPPED, made));
  return made;
}

export const isPlainFunction = (value: unknown): value is Fn =>
  typeof value === "function" && !memberOf(memberOf(value, "prototype"), "isReactComponent");

/** What the client had under a wrapper of this line's, or the value itself. */
export function originalOf<T>(tab: Tab, value: T): T | Fn {
  const wrapped = wrappedOf(tab.o.reach.scope);
  let at: T | Fn = value;
  for (let hop = 0; isPlainFunction(at) && wrapped.has(at) && hop < HOPS; hop++)
    at = wrapped.get(at) ?? at;
  return at;
}

function wrapperFor(tab: Tab, found: Fn, adapt: (tab: Tab, out: unknown) => void): Fn {
  const base = originalOf(tab, found);
  const known = tab.made.get(base);
  if (known) return known;
  const wrapper = function (this: unknown, ...args: unknown[]) {
    const out = base.apply(this, args);
    if (tab.live) within(tab, "the tab list", () => adapt(tab, out));
    return out;
  };
  tab.made.set(base, wrapper);
  tab.mine.add(wrapper);
  wrappedOf(tab.o.reach.scope).set(wrapper, base);
  return wrapper;
}

const rootWrap = (tab: Tab, found: Fn) => wrapperFor(tab, found, adaptRootOutput);

// A view draws the root by its own reference: the root's element in its output takes the wrapper.
function adaptViewOutput(tab: Tab, out: unknown): void {
  for (const element of rootElementsIn(out)) {
    const type = element.type;
    if (isPlainFunction(type) && !Object.isFrozen(element))
      Reflect.set(element, "type", rootWrap(tab, type));
  }
}

const viewWrap = (tab: Tab, found: Fn) => wrapperFor(tab, found, adaptViewOutput);

function setTypes(record: object, type: Fn, elementType?: Fn): void {
  for (const one of [record, memberOf(record, "alternate")]) {
    if (!isObject(one)) continue;
    Reflect.set(one, "type", type);
    if (elementType) Reflect.set(one, "elementType", elementType);
  }
}

// Only where the wrapper still is: another party's value put over it stays, and the wrapper
// under it only passes through.
function putBack(record: unknown, field: string, wrapper: Fn, value: unknown): void {
  for (const one of [record, memberOf(record, "alternate")])
    if (isObject(one) && one[field] === wrapper) Reflect.set(one, field, value);
}

function hookMemo(tab: Tab, memo: object): void {
  const inner = memberOf(memo, "type");
  if (!isPlainFunction(inner) || tab.mine.has(inner)) return;
  const wrapper = viewWrap(tab, inner);
  Reflect.set(memo, "type", wrapper);
  tab.undo.push(() => {
    if (memberOf(memo, "type") === wrapper) Reflect.set(memo, "type", originalOf(tab, inner));
  });
}

// A mounted view keeps running the function it mounted with, so its record takes the wrapper.
function hookView(tab: Tab, view: object): boolean {
  const target = typeof memberOf(view, "type") === "function" ? view : memberOf(view, "child");
  const previous = memberOf(target, "type");
  if (!isObject(target) || !isPlainFunction(previous)) return false;
  const wrapper = viewWrap(tab, previous);
  if (wrapper === previous) return true;
  setTypes(target, wrapper);
  const ref = new WeakRef(target);
  tab.hosts.push(ref);
  tab.undo.push(() => putBack(ref.deref(), "type", wrapper, originalOf(tab, previous)));
  return true;
}

// The root mounted from the view's own reference: its element type takes the same wrapper.
function hookRoot(tab: Tab, root: object): void {
  const type = memberOf(root, "type");
  const elementType = memberOf(root, "elementType");
  if (!isPlainFunction(type)) return;
  const wrapper = rootWrap(tab, type);
  if (isPlainFunction(elementType)) tab.made.set(originalOf(tab, elementType), wrapper);
  setTypes(root, wrapper, wrapper);
  const ref = new WeakRef(root);
  tab.undo.push(() => {
    putBack(ref.deref(), "type", wrapper, originalOf(tab, type));
    putBack(ref.deref(), "elementType", wrapper, originalOf(tab, elementType));
  });
}

function otherCopies(tab: Tab, found: Located): Badge[] {
  const badges = found.pairs.flatMap(({ root }) => (listBelow(root) ?? []).map(badgeOf));
  return Array.from(new Set(badges)).filter(
    (badge): badge is Badge => badge !== undefined && badge !== tab.badge,
  );
}

// An older copy of this line hands over; a newer one keeps the tab.
function takeOver(tab: Tab, found: Located): boolean {
  const others = otherCopies(tab, found);
  if (others.some((badge) => badge.since > tab.badge.since)) {
    tab.phase = "stopped";
    reportOnce(tab, "newer-copy", "info", "a newer copy shows the tab");
    return false;
  }
  for (const badge of others) within(tab, "handing over", () => badge.stepDown());
  return true;
}

function hookAll(tab: Tab, found: Located): void {
  for (const memo of found.memos) hookMemo(tab, memo);
  for (const { host, root } of found.pairs) if (hookView(tab, host)) hookRoot(tab, root);
}

function applied(tab: Tab, found: Located): void {
  if (found.keyNamed) {
    tab.phase = "stopped";
    reportOnce(tab, "key", "warn", "the client already names its key");
    return;
  }
  if (!takeOver(tab, found)) return;
  tab.perfKey = found.perfKey;
  prepareElements(tab);
  hookAll(tab, found);
  tab.phase = "working";
  reportOnce(tab, "installed", "info", "installed");
}

function unwrapField(tab: Tab, record: object, field: string): void {
  const value = memberOf(record, field);
  if (isPlainFunction(value) && tab.mine.has(value))
    Reflect.set(record, field, originalOf(tab, value));
}

// A root that mounted again while installed took this copy's wrapper as its type.
function unwrapRecord(tab: Tab, record: object): boolean {
  for (const one of [record, memberOf(record, "alternate")].filter(isObject)) {
    unwrapField(tab, one, "type");
    unwrapField(tab, one, "elementType");
  }
  return false;
}

/** Puts back every value of the client's this copy changed, and takes the entry out. */
export function restoreClient(tab: Tab): void {
  removeOwnEntries(tab);
  for (const undo of tab.undo.splice(0)) tried(undo);
  for (const ref of tab.hosts.splice(0)) {
    const view = ref.deref();
    if (view) tried(() => walkBelow(view, (record) => unwrapRecord(tab, record)));
  }
}

/** Hooks the client's menu as found; a throw leaves the client as it was. */
export function applyFound(tab: Tab, found: Located): void {
  try {
    applied(tab, found);
  } catch (error) {
    reportError(tab, "start-up", error);
    tab.phase = "stopped";
    restoreClient(tab);
  }
}
