// What draws the plugin's area into its root on the Home. The loader draws a component of the
// plugin's inside the client's own tree, and that component carries the area into the root. Where
// the loader draws none, a React root of the plugin's own does, until the loader's component comes.
import type { Logger } from "@deck-shelves/core";
import { Component, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { guarded, methodOf } from "../shape";
import { type Shared, shared } from "../shared";

// How long the loader has to draw its component once the area has a root to draw in.
const RESERVE_AFTER_MS = 8_000;
const NO_WAY = "The client gave no way to draw on the Home.";
const GONE = "The loader stopped drawing on the Home.";

/** What is drawn over a page besides the area, in an element of its own. Only the loader's
 *  component carries it: the plugin's own root draws none. */
export interface Cover {
  readonly into: HTMLElement;
  readonly content: () => unknown;
  /** Hears that the content threw, or that nothing draws it any more. */
  readonly failed: (detail: string) => void;
}

export interface DrawerOptions {
  /** The name the loader knows the component by, one per drawer. */
  readonly name: string;
  /** The loader's router hook, which draws a component in the client's own tree. */
  readonly routerHook: unknown;
  /** The client's call that carries a tree into another element; undefined without it. */
  readonly portal: ((tree: unknown, into: Element) => unknown) | undefined;
  /** Makes a React root in an element; undefined on a client that gives no way to. */
  readonly rootIn: (host: Element) => unknown;
  readonly content: () => unknown;
  readonly failed: (detail: string) => void;
  /** The loader drew its component, so the client's interface is up. */
  readonly arrived: () => void;
}

function Content({ draw }: { draw: () => unknown }) {
  return draw() as ReactNode;
}

interface GuardProps {
  readonly failed: (detail: string) => void;
  readonly children: ReactNode;
}

// A throw of the area must not take the client's own tree with it.
export class Guard extends Component<GuardProps, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error: unknown) {
    this.props.failed(error instanceof Error ? error.message : String(error));
  }

  render() {
    return this.state.broken ? null : this.props.children;
  }
}

// The plugin's own root, in an element of its own: a new root clears its element at its first
// draw.
function ownRoot(rootIn: DrawerOptions["rootIn"], tree: ReactNode, log: Logger) {
  let host: HTMLElement | undefined;
  let root: unknown;

  function leave(): void {
    guarded(log, "the area's own root did not leave", () => methodOf(root, "unmount")?.());
    host?.remove();
    host = undefined;
    root = undefined;
  }

  return {
    leave,
    /** Draws the area in `into`; false on a client with no way to. */
    draw(into: HTMLElement): boolean {
      if (host?.parentElement === into) return true;
      leave();
      const made = into.ownerDocument.createElement("div");
      made.style.display = "contents";
      const next = guarded(log, "the area's own root was not made", () => rootIn(made));
      const render = methodOf(next, "render");
      if (!render) return false;
      host = into.appendChild(made);
      root = next;
      guarded(log, "the area was not drawn", () => render(tree));
      return true;
    },
  };
}

/** The root the loader's component draws in, and which of its draws carries the area there. */
interface Carried {
  readonly into: HTMLElement;
  readonly by: object;
}

/** What the drawing keeps from one change to the next. */
interface Drawing {
  readonly o: DrawerOptions;
  readonly log: Logger;
  /** What the loader's component draws; nothing while the plugin's own root does. */
  readonly portal: Shared<Carried | undefined>;
  /** What the same draw carries over the Home. */
  readonly cover: Shared<Cover | undefined>;
  readonly own: ReturnType<typeof ownRoot>;
  /** The loader's live draws of the component, the latest last. */
  readonly draws: object[];
  /** The loader took the component. */
  registered: boolean;
  into: HTMLElement | undefined;
  /** The loader had its time to draw and did not. */
  waited: boolean;
  wait: ReturnType<typeof setTimeout> | undefined;
  /** Failed or stopped: nothing is drawn any more. */
  over: boolean;
}

// Who draws in a root: the loader once its component is up; the plugin's own root when the loader
// takes no component or let the wait pass; nobody while the loader may still come.
function turn(d: Drawing, where: HTMLElement | undefined): "idle" | "loader" | "own" | "waiting" {
  if (!where) return "idle";
  if (d.draws.length > 0) return "loader";
  return d.registered && !d.waited ? "waiting" : "own";
}

// The loader can have the component drawn in more than one place: the latest draw carries the
// area, and the others carry nothing.
function carried(d: Drawing, into: HTMLElement | undefined): Carried | undefined {
  const by = d.draws.at(-1);
  const now = d.portal.current();
  if (!into || !by) return undefined;
  return now?.into === into && now.by === by ? now : { into, by };
}

function late(d: Drawing): void {
  d.wait = undefined;
  d.waited = true;
  d.log.warn("the loader did not draw the Home's component; the plugin draws its area itself");
  sync(d);
}

function waitFor(d: Drawing, waiting: boolean): void {
  if (waiting) {
    d.wait ??= setTimeout(() => late(d), RESERVE_AFTER_MS);
    return;
  }
  clearTimeout(d.wait);
  d.wait = undefined;
}

function drawOwn(d: Drawing, where: HTMLElement | undefined): void {
  if (!where) d.own.leave();
  else if (!d.own.draw(where)) fail(d, NO_WAY);
}

// Told once the draw under way is done.
const told = (cover: Cover, detail: string) => queueMicrotask(() => cover.failed(detail));

function sync(d: Drawing): void {
  const where = d.over ? undefined : d.into;
  const by = turn(d, where);
  waitFor(d, by === "waiting");
  d.portal.set(carried(d, by === "loader" ? where : undefined));
  drawOwn(d, by === "own" ? where : undefined);
  // What lies over a page is drawn by the loader's component alone, wherever the area is.
  const cover = d.cover.current();
  if (cover && undrawn(d)) told(cover, GONE);
}

const undrawn = (d: Drawing) => d.over || d.draws.length === 0;

// Reported once the draw that threw is done, so the core can take the area out at once.
function fail(d: Drawing, detail: string): void {
  queueMicrotask(() => {
    if (d.over) return;
    d.over = true;
    sync(d);
    d.o.failed(detail);
  });
}

function counted(d: Drawing, draw: object, live: boolean): void {
  const others = d.draws.filter((other) => other !== draw);
  d.draws.splice(0, d.draws.length, ...others, ...(live ? [draw] : []));
}

// Heard once the loader's own draw is done, never inside it.
function seen(d: Drawing, draw: object, live: boolean): void {
  queueMicrotask(() => {
    if (d.over) return;
    counted(d, draw, live);
    d.waited = false;
    sync(d);
    if (live) d.o.arrived();
  });
}

type Carry = NonNullable<DrawerOptions["portal"]>;

// A tree the client would not carry fails the area, and never throws into the loader's own draw.
function carriedTo(d: Drawing, carry: Carry, tree: ReactNode, into: HTMLElement): ReactNode {
  const made = guarded(d.log, "the area was not carried to its root", () => carry(tree, into));
  if (made === undefined) fail(d, NO_WAY);
  return (made ?? null) as ReactNode;
}

// The cover goes to its own element behind a guard of its own: its throw is the cover's failure,
// and the area stays drawn.
function covering(d: Drawing, carry: Carry, cover: Cover): ReactNode {
  const tree = (
    <Guard failed={(detail) => told(cover, detail)}>
      <Content draw={cover.content} />
    </Guard>
  );
  const made = guarded(d.log, "the cover was not carried to its element", () =>
    carry(tree, cover.into),
  );
  if (made === undefined) told(cover, NO_WAY);
  return (made ?? null) as ReactNode;
}

// The latest draw carries the area to its root and the cover to its element; the cover goes on
// when the area has no root, over a page that is not the Home.
function carriedBy(d: Drawing, me: object, carry: Carry, tree: ReactNode): ReactNode {
  if (d.draws.at(-1) !== me) return null;
  const drawn = d.portal.current();
  const cover = d.cover.current();
  return (
    <>
      {drawn?.by === me ? carriedTo(d, carry, tree, drawn.into) : null}
      {cover ? covering(d, carry, cover) : null}
    </>
  );
}

function bridgeOf(d: Drawing, tree: ReactNode, carry: Carry) {
  return function Bridge() {
    const [me] = useState(() => ({}));
    useSyncExternalStore(d.portal.subscribe, d.portal.current, d.portal.current);
    useSyncExternalStore(d.cover.subscribe, d.cover.current, d.cover.current);
    useEffect(() => {
      seen(d, me, true);
      return () => seen(d, me, false);
    }, [me]);
    return carriedBy(d, me, carry, tree);
  };
}

// The loader takes the component when it has the call and the call does not throw. A component
// that could carry nothing into the root is not handed over.
function register(d: Drawing, tree: ReactNode): boolean {
  const add = methodOf(d.o.routerHook, "addGlobalComponent");
  if (!add || !d.o.portal) return false;
  const bridge = bridgeOf(d, tree, d.o.portal);
  const done = guarded(d.log, "the loader took no component for the Home", () => {
    add(d.o.name, bridge);
    return true;
  });
  return done === true;
}

/** Draws the area in the root it is given, through the loader where the loader draws. */
export function drawer(o: DrawerOptions, log: Logger) {
  const tree = (
    <Guard failed={(detail) => fail(d, detail)}>
      <Content draw={o.content} />
    </Guard>
  );
  const d: Drawing = {
    o,
    log,
    portal: shared<Carried | undefined>(undefined),
    cover: shared<Cover | undefined>(undefined),
    own: ownRoot(o.rootIn, tree, log),
    draws: [],
    registered: false,
    into: undefined,
    waited: false,
    wait: undefined,
    over: false,
  };
  d.registered = register(d, tree);

  return {
    /** The root to draw in, or none to draw nothing. */
    into(root: HTMLElement | undefined): void {
      d.into = root;
      sync(d);
    },
    fail: (detail: string) => fail(d, detail),
    /** Whether the loader's component draws the area now. */
    carries: () => d.portal.current() !== undefined,
    /** Whether the loader draws its component, with the area or without it. */
    drawing: () => !d.over && d.draws.length > 0,
    /** Draws a cover while the loader's component draws the area; undefined draws none. */
    cover: (shown: Cover | undefined) => d.cover.set(shown),
    stop(): void {
      d.over = true;
      sync(d);
      guarded(log, "the loader kept the Home's component", () =>
        methodOf(o.routerHook, "removeGlobalComponent")?.(o.name),
      );
    },
  };
}
