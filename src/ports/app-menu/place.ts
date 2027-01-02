// The plugin's entries kept in the client's game menus: a pass in each render of one puts them in
// its top-level list, once, right before the client's Properties entry. Wrappers on the prototypes
// of the menu's class and its body; detaching puts back each slot no other party replaced since.
import { ancestorsOf, recordOf } from "@open-gaming-tools/steam/engine";
import { tried } from "../../client/values";
import { isObject, memberOf } from "../shape";

export type MenuEvent =
  | { readonly type: "attached" | "attach-failed" | "detached" }
  /** A game menu mounted; `placed` when the list it shows has the entries. */
  | { readonly type: "mounted"; readonly placed: boolean }
  | { readonly type: "placed"; readonly entries: number; readonly ms: number }
  | { readonly type: "rejected" | "empty" | "failed"; readonly ms: number };

export interface PlaceInputs {
  /** The client's game menu class, the very one it draws. */
  readonly menu: unknown;
  /** Whether a candidate is a game menu's top-level list, given the props it was found under. */
  readonly check: (candidate: unknown, props: unknown) => boolean;
  /** The elements to put in a list, in order; anything but a list with some puts none. */
  readonly entries: (list: unknown[], props: unknown) => unknown;
  /** Takes the plugin's elements out of a list, in place. */
  readonly remove: (list: unknown[]) => void;
  /** The plugin's separator before its entries, or nothing. */
  readonly separator?: () => unknown;
  readonly events?: (event: MenuEvent) => void;
}

export interface Attachment {
  detach(): void;
}

type Method = (this: unknown, ...args: unknown[]) => unknown;

/** A slot of a prototype this module replaced, and what it held before. */
interface Slot {
  readonly owner: object;
  readonly name: string;
  readonly before: PropertyDescriptor | undefined;
  wrapper: Method | undefined;
}

interface Installation {
  readonly placer: Placer;
  readonly inputs: PlaceInputs;
  readonly handle: Attachment;
  readonly slots: Slot[];
  active: boolean;
  /** The lists a check accepted, the arrays a pass looked at, and the props an update check saw. */
  readonly accepted: WeakSet<object>;
  readonly examined: WeakSet<object>;
  /** The lists the entries went into. */
  readonly filled: WeakSet<object>;
  readonly checked: WeakSet<object>;
}

interface Placer {
  readonly attached: WeakMap<object, Installation>;
  /** Each wrapper put in a slot, with the slot and the installation that put it. */
  readonly layers: WeakMap<object, { readonly slot: Slot; readonly inst: Installation }>;
}

type Outcome = { type: "placed"; entries: number } | { type: "rejected" | "empty" | "failed" };
type Queued = readonly [unknown, number];

interface Source {
  readonly root: unknown;
  readonly level: number;
  readonly props: unknown;
}

interface Found {
  list: unknown[] | undefined;
  threw: boolean;
  checks: number;
}

// Element levels a pass goes below what it observes, and the most it looks at.
const SEARCH_LEVELS = 5;
const MAX_CHECKS = 16;
const MAX_NODES = 32;
const MAX_FIBER_HOPS = 4;
const FRAGMENT = Symbol.for("react.fragment");

const isElement = (value: unknown) => typeof memberOf(value, "$$typeof") === "symbol";
const childrenOf = (props: unknown) => memberOf(props, "children");
const hasRender = (type: unknown): type is new () => object =>
  typeof type === "function" && typeof memberOf(type.prototype, "render") === "function";
const now = () => tried(() => performance.now()) ?? 0;
const isAccepted = (inst: Installation, list: unknown) => isObject(list) && inst.accepted.has(list);

/** Whether a class is the menu's, or one another party makes from it to draw in its place. */
export const isMenuClass = (type: unknown, menu: unknown): boolean =>
  type === menu || (hasRender(menu) && memberOf(type, "prototype") instanceof menu);

function emit(events: PlaceInputs["events"], event: MenuEvent): void {
  try {
    events?.(event);
  } catch {
    // The sink's own errors stay its own.
  }
}

function accepts(inst: Installation, candidate: unknown[], props: unknown): boolean | undefined {
  try {
    return inst.inputs.check(candidate, props) === true;
  } catch {
    return undefined;
  }
}

function queueArrays(queue: Queued[], items: readonly unknown[], level: number): void {
  for (const item of items.slice(0, MAX_NODES)) {
    if (queue.length >= MAX_NODES) return;
    if (Array.isArray(item)) queue.push([item, level]);
  }
}

// An array leads only to the arrays it holds, an element to its children.
function expand(queue: Queued[], node: unknown, level: number): void {
  if (Array.isArray(node)) queueArrays(queue, node, level);
  else if (level < SEARCH_LEVELS && isElement(node) && queue.length < MAX_NODES)
    queue.push([childrenOf(memberOf(node, "props")), level + 1]);
}

function examine(inst: Installation, found: Found, array: unknown[], props: unknown): void {
  found.checks++;
  inst.examined.add(array);
  const answer = accepts(inst, array, props);
  if (answer) found.list = array;
  else if (answer === undefined) found.threw = true;
}

// Breadth first, so the shallow places where the client puts the list come first.
function findList(inst: Installation, source: Source): Found {
  const found: Found = { list: undefined, threw: false, checks: 0 };
  const queue: Queued[] = [[source.root, source.level]];
  for (let at = 0; at < queue.length && found.checks < MAX_CHECKS && !found.list; at++) {
    const [node, level] = queue[at];
    if (Array.isArray(node)) examine(inst, found, node, source.props);
    expand(queue, node, level);
  }
  return found;
}

const drawnBy = (value: unknown, classComponent: boolean) =>
  isElement(value) && hasRender(memberOf(value, "type")) === classComponent;

// The client's Properties slot: a fragment with no key holding its separator and one entry.
function isPropertiesSlot(value: unknown): boolean {
  if (!isElement(value) || memberOf(value, "key") != null) return false;
  if (memberOf(value, "type") !== FRAGMENT) return false;
  const pair = childrenOf(memberOf(value, "props"));
  return (
    Array.isArray(pair) && pair.length === 2 && drawnBy(pair[0], false) && drawnBy(pair[1], true)
  );
}

function propertiesAt(list: readonly unknown[]): number {
  const at = list.map(isPropertiesSlot).lastIndexOf(true);
  return at < 0 ? list.length : at;
}

function blockOf(inputs: PlaceInputs, entries: readonly unknown[]): unknown[] {
  const separator = inputs.separator?.();
  return isObject(separator) ? [separator, ...entries] : [...entries];
}

function place(inst: Installation, list: unknown[], props: unknown): Outcome {
  if (!Object.isExtensible(list)) return { type: "failed" };
  const entries = inst.inputs.entries(list, props);
  if (!Array.isArray(entries) || entries.length === 0) {
    inst.inputs.remove(list);
    return { type: "empty" };
  }
  const block = blockOf(inst.inputs, entries);
  // The caller's own code may have detached this installation meanwhile.
  if (!inst.active) return { type: "failed" };
  inst.inputs.remove(list);
  list.splice(propertiesAt(list), 0, ...block);
  inst.filled.add(list);
  return { type: "placed", entries: entries.length };
}

function passOver(inst: Installation, source: Source): Outcome {
  const found = findList(inst, source);
  if (!found.list) return { type: found.threw ? "failed" : "rejected" };
  inst.accepted.add(found.list);
  return place(inst, found.list, source.props);
}

function runPass(inst: Installation, read: () => Source): void {
  const started = now();
  const outcome: Outcome = tried(() => passOver(inst, read())) ?? { type: "failed" };
  const ms = Math.max(0, now() - started);
  const event: MenuEvent =
    outcome.type === "placed"
      ? { type: "placed", entries: outcome.entries, ms }
      : { type: outcome.type, ms };
  emit(inst.inputs.events, event);
}

const observeProps = (inst: Installation, props: unknown) =>
  runPass(inst, () => ({ root: childrenOf(props), level: 1, props }));

// The list the body shows now.
const shownList = (self: unknown) => childrenOf(memberOf(self, "props"));

// The client's menu component sits between a game menu and its body.
const instanceRecord = (self: unknown): unknown => (isObject(self) ? recordOf(self) : undefined);

function underGameMenu(inst: Installation, self: unknown): boolean {
  return ancestorsOf(instanceRecord(self), MAX_FIBER_HOPS).some((record) =>
    isMenuClass(memberOf(record, "type"), inst.inputs.menu),
  );
}

// The props of a body's first render, when its list is one no pass has looked at yet.
function freshProps(inst: Installation, self: unknown): unknown {
  const props = memberOf(self, "props");
  const list = childrenOf(props);
  return isObject(list) && !inst.examined.has(list) && underGameMenu(inst, self)
    ? props
    : undefined;
}

function previousOf(slot: Slot, self: unknown): unknown {
  const { before } = slot;
  if (before) return "value" in before ? before.value : before.get?.call(self);
  const parent: unknown = Object.getPrototypeOf(slot.owner);
  return isObject(parent) ? Reflect.get(parent, slot.name, self) : undefined;
}

function callPrevious(slot: Slot, self: unknown, args: unknown[]): unknown {
  const previous = previousOf(slot, self);
  return typeof previous === "function" ? previous.apply(self, args) : undefined;
}

function flagsOf(before: PropertyDescriptor | undefined) {
  if (!before) return { writable: true, enumerable: false, configurable: true };
  return {
    writable: "value" in before ? before.writable === true : true,
    enumerable: before.enumerable === true,
    configurable: before.configurable === true,
  };
}

function replaceSlot(
  inst: Installation,
  owner: object,
  name: string,
  wrap: (slot: Slot) => Method,
) {
  const before = Object.getOwnPropertyDescriptor(owner, name);
  const slot: Slot = { owner, name, before, wrapper: undefined };
  const wrapper = wrap(slot);
  slot.wrapper = wrapper;
  Object.defineProperty(owner, name, { value: wrapper, ...flagsOf(before) });
  inst.slots.push(slot);
  inst.placer.layers.set(wrapper, { slot, inst });
}

const layerOf = (placer: Placer, descriptor: PropertyDescriptor | undefined) =>
  descriptor && "value" in descriptor ? placer.layers.get(Object(descriptor.value)) : undefined;

// What the slot held before this module, past the wrappers of installations that detached.
function earlierOf(placer: Placer, slot: Slot): PropertyDescriptor | undefined {
  let { before } = slot;
  for (
    let layer = layerOf(placer, before);
    layer && !layer.inst.active;
    layer = layerOf(placer, before)
  )
    before = layer.slot.before;
  return before;
}

// The earlier value goes back unless another party has replaced the slot since.
function restoreSlot(placer: Placer, slot: Slot): void {
  try {
    const current = Object.getOwnPropertyDescriptor(slot.owner, slot.name);
    if (current?.value !== slot.wrapper) return;
    const before = earlierOf(placer, slot);
    if (before) Object.defineProperty(slot.owner, slot.name, before);
    else Reflect.deleteProperty(slot.owner, slot.name);
  } catch {
    // The wrapper stays in place and only passes through.
  }
}

function menuRender(inst: Installation) {
  return (slot: Slot): Method =>
    function render(this: unknown, ...args: unknown[]): unknown {
      const output = callPrevious(slot, this, args);
      const props = memberOf(this, "props");
      if (inst.active) runPass(inst, () => ({ root: output, level: 0, props }));
      return output;
    };
}

function heardUpdate(inst: Installation, self: unknown, next: unknown): void {
  if (!isObject(next)) return;
  inst.checked.add(next);
  if (isAccepted(inst, shownList(self))) observeProps(inst, next);
}

// Bodies of other menus share the class, so only a body that shows an accepted list gets passes.
function bodyUpdateCheck(inst: Installation) {
  return (slot: Slot): Method =>
    function shouldComponentUpdate(this: unknown, ...args: unknown[]): unknown {
      if (inst.active) tried(() => heardUpdate(inst, this, args[0]));
      return callPrevious(slot, this, args);
    };
}

function heardWillUpdate(inst: Installation, self: unknown, next: unknown): void {
  if (!isObject(next) || inst.checked.has(next)) return;
  const shown = shownList(self);
  if (childrenOf(next) !== shown && isAccepted(inst, shown)) observeProps(inst, next);
}

// React skips the update check when a forced update brings new props, but still calls this.
function bodyWillUpdate(inst: Installation) {
  return (slot: Slot): Method =>
    function UNSAFE_componentWillUpdate(this: unknown, ...args: unknown[]): unknown {
      if (inst.active) tried(() => heardWillUpdate(inst, this, args[0]));
      return callPrevious(slot, this, args);
    };
}

function freshPass(inst: Installation, self: unknown): void {
  if (!inst.active) return;
  const props = tried(() => freshProps(inst, self));
  if (props !== undefined) observeProps(inst, props);
}

// A body can mount again inside an open game menu, with a fresh list only its first render sees.
// The client's observer runs this render once per body.
function bodyRender(inst: Installation) {
  return (slot: Slot): Method =>
    function render(this: unknown, ...args: unknown[]): unknown {
      freshPass(inst, this);
      return callPrevious(slot, this, args);
    };
}

const newerLifecycles = (body: unknown, prototype: object) =>
  typeof memberOf(body, "getDerivedStateFromProps") === "function" ||
  typeof memberOf(prototype, "getSnapshotBeforeUpdate") === "function";

function hookBody(inst: Installation, body: unknown, prototype: object): void {
  if (typeof memberOf(prototype, "shouldComponentUpdate") === "function")
    replaceSlot(inst, prototype, "shouldComponentUpdate", bodyUpdateCheck(inst));
  // React calls a will-update only on a class without the newer lifecycles.
  if (!newerLifecycles(body, prototype))
    replaceSlot(inst, prototype, "UNSAFE_componentWillUpdate", bodyWillUpdate(inst));
  replaceSlot(inst, prototype, "render", bodyRender(inst));
}

// The records down the first child of each, from the one below `record`.
function* firstChildren(record: unknown): Generator<unknown> {
  let at = memberOf(record, "child");
  for (let n = 0; isObject(at) && n < MAX_FIBER_HOPS; n++) {
    yield at;
    at = at.child;
  }
}

// The body is a class below the menu's own record.
function bodyClassOf(inst: Installation, record: unknown): unknown {
  for (const below of firstChildren(record)) {
    const type = memberOf(below, "type");
    const shows = childrenOf(memberOf(below, "memoizedProps"));
    if (type !== inst.inputs.menu && hasRender(type) && isAccepted(inst, shows)) return type;
  }
  return undefined;
}

function findBody(inst: Installation, self: unknown): void {
  const record = instanceRecord(self);
  const body = bodyClassOf(inst, record) ?? bodyClassOf(inst, memberOf(record, "alternate"));
  const prototype = memberOf(body, "prototype");
  if (isObject(prototype) && !inst.slots.some((slot) => slot.owner === prototype))
    hookBody(inst, body, prototype);
}

// Whether a menu that just mounted shows a list with the entries.
function showsEntries(inst: Installation, self: unknown): boolean {
  const record = instanceRecord(self);
  return [record, memberOf(record, "alternate")]
    .flatMap((at) => [...firstChildren(at)])
    .map((below) => childrenOf(memberOf(below, "memoizedProps")))
    .some((list) => isObject(list) && inst.filled.has(list));
}

function menuMount(inst: Installation) {
  return (slot: Slot): Method =>
    function componentDidMount(this: unknown, ...args: unknown[]): unknown {
      const result = callPrevious(slot, this, args);
      if (inst.active) {
        // Without the body, later lists of this menu get no entries.
        tried(() => findBody(inst, this));
        const placed = tried(() => showsEntries(inst, this)) === true;
        emit(inst.inputs.events, { type: "mounted", placed });
      }
      return result;
    };
}

function restoreAll(inst: Installation): void {
  for (const slot of inst.slots.splice(0).reverse()) restoreSlot(inst.placer, slot);
}

function detach(inst: Installation): void {
  if (!inst.active) return;
  inst.active = false;
  restoreAll(inst);
  const menu = Object(inst.inputs.menu);
  if (inst.placer.attached.get(menu) === inst) inst.placer.attached.delete(menu);
  emit(inst.inputs.events, { type: "detached" });
}

function install(placer: Placer, inputs: PlaceInputs): Attachment | undefined {
  const inst: Installation = {
    placer,
    inputs,
    handle: { detach: () => detach(inst) },
    slots: [],
    active: true,
    accepted: new WeakSet(),
    examined: new WeakSet(),
    filled: new WeakSet(),
    checked: new WeakSet(),
  };
  try {
    const prototype = Object(memberOf(inputs.menu, "prototype"));
    replaceSlot(inst, prototype, "render", menuRender(inst));
    replaceSlot(inst, prototype, "componentDidMount", menuMount(inst));
  } catch {
    inst.active = false;
    restoreAll(inst);
    return undefined;
  }
  placer.attached.set(Object(inputs.menu), inst);
  emit(inputs.events, { type: "attached" });
  return inst.handle;
}

const usable = (inputs: PlaceInputs) =>
  hasRender(inputs.menu) &&
  [inputs.check, inputs.entries, inputs.remove].every((input) => typeof input === "function");

function attach(placer: Placer, inputs: PlaceInputs): Attachment | undefined {
  const known = isObject(inputs.menu) ? placer.attached.get(inputs.menu) : undefined;
  if (known) return known.handle;
  const made = usable(inputs) ? install(placer, inputs) : undefined;
  if (!made) emit(inputs.events, { type: "attach-failed" });
  return made;
}

/**
 * Attaches to game menu classes, each at most once at a time: attaching a class again while it is
 * attached answers the same attachment and leaves the new inputs unused.
 */
export function entryPlacer() {
  const placer: Placer = { attached: new WeakMap(), layers: new WeakMap() };
  return {
    attach(inputs: PlaceInputs): Attachment | undefined {
      try {
        return attach(placer, inputs);
      } catch {
        return undefined;
      }
    },
  };
}
