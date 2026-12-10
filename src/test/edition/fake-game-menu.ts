// A stand-in for the client's game menu and the parts of the loader's library around it: the
// menu's class and its body, both drawn once and then from a render of their own as the client's
// observer does; the small component that draws the class; and a harness that mounts and updates
// them in the order React does, with records linking each instance to what it drew.
import { vi } from "vitest";

export type Props = Record<string, unknown>;
export interface El {
  readonly $$typeof: symbol;
  readonly type: unknown;
  readonly key: string | null;
  readonly props: Props;
}

const ELEMENT = Symbol.for("react.transitional.element");
export const FRAGMENT = Symbol.for("react.fragment");

export const el = (type: unknown, props: Props = {}, key: string | null = null): El => ({
  $$typeof: ELEMENT,
  type,
  key,
  props,
});

export class MenuItem {
  render() {
    return null;
  }
}
export function MenuGroup() {
  return null;
}
export function Separator() {
  return null;
}
export function AppsEntry() {
  return null;
}
function Container() {
  return null;
}

export const entry = (key: string | null = null, label = "entry") =>
  el(MenuItem, { onSelected() {}, children: label }, key);
export const submenu = (children: unknown[], key: string | null = null) =>
  el(MenuGroup, { label: "group", children }, key);
export const properties = () => el(FRAGMENT, { children: [el(Separator), entry()] });

export interface Layout {
  readonly appid?: number;
  /** How many apps the menu is for. */
  readonly apps?: number;
  readonly installed?: boolean;
  /** No Properties slot, as with the kiosk lock. */
  readonly locked?: boolean;
  /** Another party's elements, right before the Properties slot, and after it. */
  readonly others?: () => unknown[];
  readonly after?: () => unknown[];
  /** A list that takes no change, as a development build of React gives. */
  readonly frozen?: boolean;
}

const appsOf = (layout: Layout) =>
  Array.from({ length: layout.apps ?? 1 }, (_, at) => ({ appid: (layout.appid ?? 10) + at }));

function manageList(layout: Layout, apps: unknown[]): unknown[] {
  const uninstall = el(FRAGMENT, { children: [el(Separator), entry("uninstall")] });
  return [entry(), el(AppsEntry, { rgApps: apps }), layout.installed ? uninstall : false];
}

/** A game menu's top-level list, in the client's order of slots. */
export function topLevelList(layout: Layout = {}): unknown[] {
  const apps = appsOf(layout);
  const last = layout.locked || apps.length > 1 ? false : properties();
  const list = [
    entry(null, "Play"),
    undefined,
    false,
    entry(null, "Add to favorites"),
    submenu([entry("add-1"), entry("add-2")]),
    false,
    el(AppsEntry, { rgApps: apps }),
    submenu(manageList(layout, apps)),
    el(AppsEntry, { rgApps: apps }),
    ...(layout.others?.() ?? []),
    last,
    ...(layout.after?.() ?? []),
  ];
  if (layout.frozen) Object.freeze(list);
  return list;
}

export interface Counts {
  gameRenders: number;
  bodyRenders: number;
  bodies: number;
}

// The client's observer: the first render of an instance defines the render it keeps, and the
// class gets a shallow update check.
function observe(type: { prototype: object }): void {
  const prototype = type.prototype as Props;
  const own = prototype.render as (this: unknown) => unknown;
  prototype.render = function render(this: object) {
    const fixed = () => own.call(this);
    Object.defineProperty(this, "render", { value: fixed, writable: false, configurable: false });
    return fixed();
  };
  prototype.shouldComponentUpdate = function shouldComponentUpdate(
    this: { props: Props },
    next: Props,
  ) {
    return Object.keys(next).some((key) => next[key] !== this.props[key]);
  };
}

/** The client's game menu world; with `newer`, the body has a lifecycle that leaves out its
 *  will-update. */
export function gameMenuWorld(options: { newer?: boolean } = {}) {
  const counts: Counts = { gameRenders: 0, bodyRenders: 0, bodies: 0 };

  class GameMenu {
    props: Props;
    state = null;
    constructor(props: Props) {
      this.props = props;
    }
    render() {
      counts.gameRenders++;
      return el(Menu, { label: "title", children: topLevelList(this.props.layout as Layout) });
    }
    componentDidMount() {}
  }

  class MenuBody {
    props: Props;
    state = null;
    constructor(props: Props) {
      counts.bodies++;
      this.props = props;
    }
    render() {
      counts.bodyRenders++;
      return el(Container, { children: [this.props.children, el("div"), false] });
    }
  }

  function Menu(props: Props) {
    return el(MenuBody, { ...props, labelId: "label" });
  }

  observe(GameMenu);
  observe(MenuBody);
  if (options.newer) Object.assign(MenuBody.prototype, { getSnapshotBeforeUpdate: () => null });

  function renderer(props: Props) {
    return el(GameMenu, { ...props, navigator: {}, instance: {} });
  }

  return { counts, GameMenu, MenuBody, Menu, renderer };
}

export type World = ReturnType<typeof gameMenuWorld>;

interface Instance {
  props: Props;
  render(): unknown;
  componentDidMount?(): void;
  shouldComponentUpdate?(next: Props): boolean;
  UNSAFE_componentWillUpdate?(next: Props): void;
  _reactInternals?: unknown;
}

/** One game menu, mounted: the instances and the list its body shows. */
export interface Mounted {
  readonly game: Instance;
  body: Instance;
  /** The list the body shows now. */
  list(): unknown[];
  /** A forced update of the game menu: a fresh list reaches the body as new props. */
  forceGame(): void;
  /** A forced update of the body: the same props, drawn again. */
  forceBody(): void;
  /** Both in one render: the body's will-update gets the new props, with no update check. */
  forceBoth(): void;
  /** The client's menu component and its body mount again inside the open menu. */
  remountBody(): void;
}

const construct = (type: unknown, props: Props) =>
  new (type as new (props: Props) => Instance)(props);

function bodyOf(output: unknown): { type: unknown; props: Props } {
  const menu = output as El;
  return (menu.type as (props: Props) => El)(menu.props);
}

function update(body: Instance, next: Props): void {
  if (body.shouldComponentUpdate?.(next) === false) return;
  body.UNSAFE_componentWillUpdate?.(next);
  body.props = next;
  body.render();
}

/** Mounts a game menu as React would: the class draws, the body mounts, then the class mounts. */
export function mountMenu(
  world: World,
  layout: Layout = {},
  type: unknown = world.GameMenu,
): Mounted {
  const props = { overview: appsOf(layout)[0], layout, client: "x" };
  const game = construct(type, props);
  const drawn = bodyOf(game.render());
  const body = construct(drawn.type, drawn.props);
  body.render();
  const bodyRecord = { type: drawn.type, memoizedProps: drawn.props, child: null };
  const menuRecord = { type: world.Menu, child: bodyRecord };
  const gameRecord = { type, child: menuRecord, alternate: null };
  Object.assign(bodyRecord, { return: menuRecord });
  Object.assign(menuRecord, { return: gameRecord });
  Object.assign(gameRecord, { stateNode: game });
  Object.assign(bodyRecord, { stateNode: body });
  game._reactInternals = gameRecord;
  body._reactInternals = bodyRecord;
  game.componentDidMount?.();
  const mounted: Mounted = {
    game,
    body,
    list: () => mounted.body.props.children as unknown[],
    forceGame: () => update(mounted.body, bodyOf(game.render()).props),
    forceBody() {
      mounted.body.UNSAFE_componentWillUpdate?.(mounted.body.props);
      mounted.body.render();
    },
    forceBoth() {
      const next = bodyOf(game.render()).props;
      mounted.body.UNSAFE_componentWillUpdate?.(next);
      mounted.body.props = next;
      mounted.body.render();
    },
    remountBody() {
      const drawn = bodyOf(game.render());
      const fresh = construct(drawn.type, drawn.props);
      fresh._reactInternals = {
        type: drawn.type,
        memoizedProps: drawn.props,
        return: menuRecord,
        stateNode: fresh,
      };
      mounted.body = fresh;
      fresh.render();
    },
  };
  return mounted;
}

/** The keys in a list, the client's own as null. */
export const keysOf = (list: readonly unknown[]) =>
  list.filter((item) => item && typeof item === "object").map((item) => (item as El).key);

/** The loader's library over the world: the modules, the variables and the render helper. */
export function libraryOver(world: World, where: "modules" | "variables" = "modules") {
  const shown: { menu: El; anchor: unknown }[] = [];
  const holder = { renderer: world.renderer, decoy: (a: unknown, b: unknown) => [a, b] };
  const modules = where === "modules" ? [holder] : [{ decoy: holder.decoy }];
  const variables = where === "variables" ? [world.renderer] : [];
  const library = {
    MenuItem,
    MenuGroup,
    MenuSeparator: Separator,
    findModule: vi.fn((filter: (module: unknown) => boolean) => modules.find(filter)),
    findVar: vi.fn((filter: (value: unknown) => boolean) => variables.find(filter)),
    fakeRenderComponent: vi.fn((component: (props: Props) => unknown) => component({})),
    showContextMenu: (menu: El, anchor: unknown) => shown.push({ menu, anchor }),
  };
  return { library, shown };
}
