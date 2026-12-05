// Where the client keeps its Quick Access menu in its mounted tree: the root that builds the tab
// list, by the props it takes, and the memo view above it; and whether the client already names
// the own tab's key. Reads only.
import {
  ancestorsOf,
  PANEL_ROOT,
  QUICK_ACCESS_TAB_KEYS,
  recordOf,
  walk,
} from "@open-gaming-tools/steam/engine";
import { tried } from "../../client/values";
import { isObject, memberOf, methodOf } from "../shape";
import type { TabList } from "./state";

/** A view above a root, and the root. */
export interface Pair {
  readonly host: object;
  readonly root: object;
}

export interface Located {
  readonly pairs: readonly Pair[];
  /** The memo views the tree mounts above the roots, each once. */
  readonly memos: readonly object[];
  /** The key of the client's performance tab, which the own tab goes after, as the steam package
   *  names the client's tabs. */
  readonly perfKey: number;
  /** Whether the client already names the key. */
  readonly keyNamed: boolean;
}

// How many nodes of the page are looked at for the first record, how many records of the tree,
// how far above a root its view may be, how many records below a root its list may be, and how
// much of a render's output is walked.
const NODES = 300;
const RECORDS = 40_000;
const CLIMB = 16;
const BELOW = 128;
const OUTPUT = 300;
const DEPTH = 16;
const SHOW_ELEMENT = 1;

const MEMO = Symbol.for("react.memo");
const PORTAL = Symbol.for("react.portal");
const ROOT_PROPS = [PANEL_ROOT.header, "onFocusNavActivated", "onFocusNavDeactivated"];

export const isMemo = (value: unknown) => memberOf(value, "$$typeof") === MEMO;

const isEntry = (value: unknown) =>
  typeof memberOf(value, "key") === "number" && isObject(value) && "panel" in value;

export const isTabList = (value: unknown): value is TabList =>
  Array.isArray(value) && value.length > 0 && value.every(isEntry);

export const isRootProps = (props: unknown) =>
  isObject(props) && ROOT_PROPS.every((name) => name in props);

const isElement = (value: unknown): value is Readonly<Record<string, unknown>> =>
  isObject(value) && typeof value.$$typeof === "symbol";

function childValues(node: Readonly<Record<string, unknown>>): unknown[] {
  if (node.$$typeof === PORTAL) return [node.children];
  return isObject(node.props) ? Object.values(node.props) : [];
}

type Visit = (element: Readonly<Record<string, unknown>>) => boolean;

// A tab list is not walked into; an element `visit` takes is not walked below.
function below(node: unknown, visit: Visit): unknown[] {
  if (Array.isArray(node)) return isTabList(node) ? [] : node;
  if (!isElement(node) || visit(node)) return [];
  return childValues(node);
}

const deeper = (children: unknown[], depth: number): [unknown, number][] =>
  children.filter(isObject).map((child) => [child, depth + 1]);

function walkOutput(out: unknown, visit: Visit): void {
  const stack: [unknown, number][] = [[out, 0]];
  for (let seen = 0; seen < OUTPUT; seen++) {
    const next = stack.pop();
    if (!next) return;
    if (next[1] <= DEPTH) stack.push(...deeper(below(next[0], visit), next[1]));
  }
}

const propsOf = (element: Readonly<Record<string, unknown>>) =>
  Object.values(isObject(element.props) ? element.props : {});

/** The tab lists among the props of a render's output. */
export function listsIn(out: unknown): TabList[] {
  const lists = new Set<TabList>();
  walkOutput(out, (element) => {
    for (const list of propsOf(element).filter(isTabList)) lists.add(list);
    return false;
  });
  return Array.from(lists);
}

/** The root's elements in a view's output. */
export function rootElementsIn(out: unknown): Readonly<Record<string, unknown>>[] {
  const found: Readonly<Record<string, unknown>>[] = [];
  walkOutput(out, (element) => {
    if (!isRootProps(element.props)) return false;
    found.push(element);
    return true;
  });
  return found;
}

function firstRecord(page: Document): unknown {
  const walker = page.createTreeWalker(page.body, SHOW_ELEMENT);
  let node: Node | null = page.body;
  for (let n = 0; node && n < NODES; n++, node = walker.nextNode()) {
    const record = recordOf(node);
    if (record) return record;
  }
  return undefined;
}

// The top of the tree, as its root names the current one.
function treeTop(record: unknown): unknown {
  const top = ancestorsOf(record, RECORDS).at(-1) ?? record;
  const current = memberOf(memberOf(top, "stateNode"), "current");
  return isObject(current) ? current : top;
}

const isRoot = (record: unknown): record is object =>
  isRootProps(memberOf(record, "memoizedProps")) && !isMemo(memberOf(record, "elementType"));

// A root is not walked into: its subtree is the panel's own.
function rootsBelow(top: unknown): object[] {
  const found: object[] = [];
  const visit = (record: unknown) => void (isRoot(record) && found.push(record));
  walk(top, visit, RECORDS, (record) => !isRoot(record));
  return found;
}

function viewAbove(root: object): object | undefined {
  const views = ancestorsOf(root, CLIMB).filter(isObject);
  return views.find((record) => isMemo(memberOf(record, "elementType")));
}

// The client's table that names each tab key, and each name its key.
function isKeyTable(value: unknown): value is Readonly<Record<string, unknown>> {
  const element = typeof memberOf(value, "$$typeof") === "symbol";
  if (!isObject(value) || Array.isArray(value) || element) return false;
  const perf = value.Perf;
  const name = typeof perf === "number" ? value[perf] : undefined;
  return typeof name === "string" && value[name] === perf;
}

// The client's own tabs as the steam package records them, then its live table where the
// loader's library reaches it.
function keyNamed(library: unknown, key: number): boolean {
  if (Object.values(QUICK_ACCESS_TAB_KEYS).includes(key)) return true;
  let table: Readonly<Record<string, unknown>> | undefined;
  const take = (value: unknown) => {
    if (isKeyTable(value)) table = value;
    return table !== undefined;
  };
  tried(() => methodOf(library, "findVar")?.(take));
  return table?.[key] !== undefined;
}

function pairsIn(page: Document): Pair[] {
  const first = page.body ? firstRecord(page) : undefined;
  const roots = first ? rootsBelow(treeTop(first)) : [];
  return roots.flatMap((root) => {
    const host = viewAbove(root);
    return host ? [{ host, root }] : [];
  });
}

/** Steam's menu, as mounted on `page`; undefined while part of it cannot be found. */
export function locate(page: Document, library: unknown, key: number): Located | undefined {
  const pairs = pairsIn(page);
  const memos = new Set(pairs.map((pair) => memberOf(pair.host, "elementType")).filter(isObject));
  if (memos.size === 0) return undefined;
  const perfKey = QUICK_ACCESS_TAB_KEYS.performance;
  return { pairs, memos: Array.from(memos), perfKey, keyNamed: keyNamed(library, key) };
}

/** The first tab list below a root, within a few records. */
export function listBelow(root: object): TabList | undefined {
  const queue: unknown[] = [memberOf(root, "child")];
  for (let i = 0; i < queue.length && i < BELOW; i++) {
    const record = queue[i];
    const list = Object.values(memberOf(record, "memoizedProps") ?? {}).find(isTabList);
    if (list) return list;
    queue.push(...["child", "sibling"].map((link) => memberOf(record, link)).filter(isObject));
  }
  return undefined;
}

/** Visits the records below `start`, within a few, until `visit` answers true. */
export function walkBelow(start: object, visit: (record: object) => boolean): void {
  const queue: unknown[] = [memberOf(start, "child")].filter(isObject);
  for (let i = 0; i < queue.length && i < BELOW; i++) {
    const record = queue[i];
    if (!isObject(record) || visit(record)) return;
    queue.push(...["child", "sibling"].map((link) => memberOf(record, link)).filter(isObject));
  }
}
