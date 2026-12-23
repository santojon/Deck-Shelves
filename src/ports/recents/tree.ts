// The Home's and the recents row's output, read and copied by its shape. Nothing the client made is
// written to: every element changed, and every element on the way to it, is a copy with the
// client's type and key.
import { isValidElement, type ReactElement } from "react";
import { isObject, memberOf } from "../shape";

type Props = Readonly<Record<string, unknown>>;
export type Node = ReactElement<Props>;

const MEMO = Symbol.for("react.memo");
// No walk reads more than this many values of an output.
const WALK_BUDGET = 120;
// The row sits six levels into the Home's output, its list and heading two and three into its own.
export const ROUTE_DEPTH = 4;
export const HOME_DEPTH = 10;
export const ROW_DEPTH = 8;

export const propsOf = (node: Node): Props => (isObject(node.props) ? node.props : {});

const isMemo = (type: unknown) =>
  memberOf(type, "$$typeof") === MEMO && typeof memberOf(type, "type") === "function";

/** The Home's own element: a memo component that takes no children. */
export const isHome = (node: Node) => isMemo(node.type) && !("children" in propsOf(node));

/** The recents row: a memo component told whether to take the focus and to draw its background. */
export function isRow(node: Node): boolean {
  const props = propsOf(node);
  return (
    isMemo(node.type) &&
    typeof props.showBackground === "boolean" &&
    typeof props.autoFocus === "boolean"
  );
}

/** The row's list of tiles: the games, the focus callback and the first tile's switch. */
export function isTileList(node: Node): boolean {
  const props = propsOf(node);
  return (
    Array.isArray(props.games) &&
    typeof props.onItemFocus === "function" &&
    typeof props.showFeaturedItem === "boolean"
  );
}

function isText(node: Node): boolean {
  const text = propsOf(node).children;
  return typeof text === "string" && text.trim() !== "";
}

const copied = (node: Node, changes: Props): Node => ({
  ...node,
  props: { ...node.props, ...changes },
});

interface Walk {
  readonly match: (node: Node) => boolean;
  budget: number;
}

function visit(walk: Walk, node: unknown, left: number): Node | undefined {
  walk.budget -= 1;
  if (left < 0 || walk.budget < 0) return undefined;
  if (Array.isArray(node)) return visitAll(walk, node, left);
  if (!isValidElement<Props>(node)) return undefined;
  return walk.match(node) ? node : visit(walk, propsOf(node).children, left - 1);
}

function visitAll(walk: Walk, items: readonly unknown[], left: number): Node | undefined {
  for (const item of items) {
    const hit = visit(walk, item, left);
    if (hit) return hit;
  }
  return undefined;
}

/** The first element through the children that `match` takes, at most `depth` levels down. */
export function findElement(root: unknown, match: (node: Node) => boolean, depth: number) {
  return visit({ match, budget: WALK_BUDGET }, root, depth);
}

/** What the row shows in place of the client's games. */
export interface RowInputs {
  readonly games: readonly number[];
  readonly large: boolean;
  readonly relay: unknown;
  /** Empty keeps the client's heading. */
  readonly title: string;
  /** One per list, so the art behind the row starts again from a new list's first game. */
  readonly artKey: string;
}

interface Edit {
  readonly list: Node;
  /** The client's list of games, which the art behind the row holds too. */
  readonly from: unknown;
  readonly inputs: RowInputs;
  heading: boolean;
  listed: boolean;
  budget: number;
}

function replaced(edit: Edit, node: Node): Node | undefined {
  const { inputs } = edit;
  if (node === edit.list) return listed(edit, node);
  if (propsOf(node).games === edit.from)
    return { ...copied(node, { games: inputs.games }), key: inputs.artKey };
  if (edit.heading || !isText(node)) return undefined;
  edit.heading = true;
  return inputs.title === "" ? node : copied(node, { children: inputs.title });
}

function listed(edit: Edit, node: Node): Node {
  const { games, large, relay } = edit.inputs;
  edit.listed = true;
  return copied(node, { games, showFeaturedItem: large, onItemFocus: relay });
}

function rebuild(edit: Edit, node: unknown, left: number): unknown {
  edit.budget -= 1;
  if (left < 0 || edit.budget < 0) return node;
  if (Array.isArray(node)) return rebuildAll(edit, node, left);
  if (!isValidElement<Props>(node)) return node;
  return replaced(edit, node) ?? rebuildChildren(edit, node, left);
}

function rebuildChildren(edit: Edit, node: Node, left: number): Node {
  const children = propsOf(node).children;
  const next = rebuild(edit, children, left - 1);
  return next === children ? node : copied(node, { children: next });
}

function rebuildAll(edit: Edit, items: readonly unknown[], left: number): readonly unknown[] {
  const next = items.map((item) => rebuild(edit, item, left));
  return next.every((item, at) => item === items[at]) ? items : next;
}

/** The row's output showing the inputs; undefined when it has no list of tiles or no heading. */
export function rowShowing(output: unknown, list: Node, inputs: RowInputs): unknown {
  const edit: Edit = {
    list,
    from: propsOf(list).games,
    inputs,
    heading: false,
    listed: false,
    budget: WALK_BUDGET,
  };
  const next = rebuild(edit, output, ROW_DEPTH);
  return edit.heading && edit.listed ? next : undefined;
}

// The list hands its focus callback an app id, an overview carrying one, or a position.
function tileApp(value: unknown, games: readonly number[]): number | undefined {
  const id = typeof value === "number" ? value : memberOf(value, "appid");
  if (typeof id !== "number") return undefined;
  if (games.includes(id)) return id;
  return value === id && Number.isInteger(id) ? games[id] : undefined;
}

/** The client's focus callback first; then which of the shown games took the focus. */
export function relayOf(
  original: unknown,
  games: readonly number[],
  focused: (appId: number) => void,
) {
  return function relay(this: unknown, ...args: unknown[]): unknown {
    const result = typeof original === "function" ? Reflect.apply(original, this, args) : undefined;
    const appId = tileApp(args[0], games);
    if (appId !== undefined) focused(appId);
    return result;
  };
}
