// A stand-in for the client's Quick Access menu, drawn by React in the jsdom: the main window's
// view, a memo that draws the menu's root through a portal into the menu's own page; the root,
// which builds the tab list once per set of inputs; the strip and the panels. The modules export
// none of them: the library's walk over module variables finds the view and the client's table of
// tab keys.
import {
  act,
  Component,
  createElement,
  memo,
  type ReactElement,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";

export type Item = Record<string | symbol, unknown> & { key: number };

const ELEMENT = Symbol.for("react.transitional.element");
const NAMES = [
  "Notifications",
  "RemotePlayTogetherControls",
  "VoiceChat",
  "Friends",
  "Settings",
  "Perf",
  "Help",
  "Soundtrack",
  "VRBatteries",
];
export const PERF = 5;

// As the client's production build makes them: elements and props nobody froze.
function el(type: unknown, props: Record<string, unknown>, key?: string): ReactElement {
  const element = { $$typeof: ELEMENT, type, key: key ?? null, ref: null, props, _owner: null };
  return { ...element, _store: { validated: 1 } } as unknown as ReactElement;
}

const noop = () => {};

class Boundary extends Component<{ children?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function fakeMenu() {
  const menu = {
    open: false,
    voice: false,
    perf: true,
    remembered: 4,
    /** The entries of each strip drawn, in order. */
    draws: [] as Item[][],
    rootMounts: 0,
    contentMounts: new Map<number, number>(),
    /** Another party's entry, put at the end of every list. */
    party: undefined as Item | undefined,
    /** Makes the strip throw while it draws an entry this answers true for. */
    crashOn: undefined as ((item: Item) => boolean) | undefined,
    table: Object.fromEntries(NAMES.flatMap((name, i) => [[name, i], [i, name]])) as Record<
      string,
      unknown
    >,
    page: document.implementation.createHTMLDocument("QuickAccess"),
    rerenders: new Set<() => void>(),
    renderApp: noop,
  };

  function Content({ k }: { k: number }) {
    useEffect(() => {
      menu.contentMounts.set(k, (menu.contentMounts.get(k) ?? 0) + 1);
    }, [k]);
    return createElement("p", null, `content ${k}`);
  }

  const entry = (key: number): Item => ({
    key,
    tab: createElement("i", { "data-client-icon": key }),
    title: createElement("h2", null, `en-${key}`),
    strTitle: `en-${key}`,
    panel: createElement(Content, { k: key }),
    vrLocation: "quick-access-menu",
  });

  function buildList(voice: boolean, perf: boolean): Item[] {
    const keys = [voice ? 2 : -1, 0, 3, 4, perf ? PERF : -1, 7, 6].filter((key) => key >= 0);
    return keys.map(entry);
  }

  function Strip({ items, selected }: { items: Item[]; selected: number }) {
    if (items.some((item) => menu.crashOn?.(item))) throw new Error("the strip failed");
    useLayoutEffect(() => {
      menu.draws.push(items.slice());
    });
    const button = (item: Item) =>
      createElement(
        "button",
        {
          key: String(item.key),
          id: `quickaccess_tab_${item.key}`,
          role: "tab",
          "aria-label": item.strTitle,
          "aria-selected": item.key === selected,
          type: "button",
        },
        item.tab as ReactNode,
      );
    return createElement("div", { role: "tablist" }, items.map(button));
  }

  // A panel mounts once it is shown with the menu open, and stays.
  const Panel = memo(function Panel(props: { item: Item; shown: boolean }) {
    const [kept, setKept] = useState(false);
    const drawn = props.shown || kept;
    if (drawn !== kept) setKept(true);
    const id = `quickaccess_content_${props.item.key}`;
    return createElement("div", { id }, drawn ? (props.item.panel as ReactNode) : null);
  });

  function Panels(props: { items: Item[]; selected: number; visible: boolean }) {
    const { items, selected, visible } = props;
    const shown = (item: Item) => visible && item.key === selected;
    const panel = (item: Item) =>
      createElement(Panel, { key: String(item.key), item, shown: shown(item) });
    return createElement("div", null, items.map(panel));
  }

  function withParty(list: Item[]): void {
    if (menu.party && !list.includes(menu.party)) list.push(menu.party);
  }

  function MenuRoot(props: { visible: boolean }) {
    const [, force] = useState(0);
    useEffect(() => {
      const again = () => force((n) => n + 1);
      menu.rootMounts += 1;
      menu.rerenders.add(again);
      return () => void menu.rerenders.delete(again);
    }, []);
    const { voice, perf } = menu;
    const list = useMemo(() => buildList(voice, perf), [voice, perf]);
    withParty(list);
    const selected = list.find((item) => item.key === menu.remembered)?.key ?? list[0]?.key ?? 0;
    const strip = el(Boundary, { children: el(Strip, { items: list, selected }) }, "strip");
    const panels = el(Panels, { items: list, selected, visible: props.visible }, "panels");
    return el("section", { children: [strip, panels] });
  }

  const View = memo(function View(props: Record<string, unknown>) {
    const portal = createPortal(el(MenuRoot, props), menu.page.body, "p");
    return el("div", { children: [el("span", { children: "view" }, "v"), portal] });
  });

  function App() {
    const [, force] = useState(0);
    menu.renderApp = () => force((n) => n + 1);
    const props = {
      active: menu.open,
      visible: menu.open,
      expanded: false,
      showHeaderAndFooter: true,
      onFocusNavActivated: noop,
      onFocusNavDeactivated: noop,
    };
    return el("main", { children: el(View, props, "view") });
  }

  const vars: unknown[] = [{ x: 1 }, buildList, MenuRoot, View, menu.table];
  const library = {
    findVar: (take: (value: unknown) => boolean) => vars.find((value) => take(value)),
  };
  const holder = { root: undefined as Root | undefined, container: document.createElement("div") };

  return {
    menu,
    View,
    MenuRoot,
    vars,
    library,
    container: holder.container,
    mount() {
      document.body.appendChild(holder.container);
      holder.root = createRoot(holder.container);
      act(() => holder.root?.render(createElement(App)));
    },
    unmount() {
      act(() => holder.root?.unmount());
      holder.container.remove();
    },
    opened(open: boolean) {
      act(() => {
        menu.open = open;
        menu.renderApp();
      });
    },
    renderRoot() {
      act(() => {
        for (const again of menu.rerenders) again();
      });
    },
    voice(on: boolean) {
      act(() => {
        menu.voice = on;
        for (const again of menu.rerenders) again();
      });
    },
    lastDraw: () => menu.draws.at(-1) ?? [],
  };
}

export type FakeMenu = ReturnType<typeof fakeMenu>;
