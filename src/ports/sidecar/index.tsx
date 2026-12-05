// The core's tabs in a column beside the Quick Access panel. The client widens the panel for a
// plugin's tab only while the panel's own menu manager shows a menu, so the column opens as one;
// without that manager it is drawn inline, and the client is asked to widen as for the chat.
import type { Logger, SidecarPort, SidecarTab } from "@deck-shelves/core";
import { keepsDefaultButton } from "@deck-shelves/core/integrations";
import type { ClientPlaces } from "@open-gaming-tools/steam";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { isObject } from "../shape";
import { shared } from "../shared";
import {
  type Column,
  ColumnFrame,
  type Edges,
  type FocusProps,
  type Frame,
  remember,
} from "./frame";
import { openGesture, padCodes } from "./gestures";
import { type PanelMenu, type PanelMenus, panelMenus } from "./menus";

type Settings = Readonly<Record<string, unknown>>;

export interface SidecarOptions {
  /** The focus target the UI port holds now. */
  readonly focus: () => unknown;
  /** The table of the pad's buttons the UI port holds now. */
  readonly codes: () => unknown;
  readonly places: ClientPlaces;
  /** Whether the panel is on screen. */
  readonly shown: () => boolean;
  readonly log: Logger;
}

// A drop of the column's menu waits this long before it counts as a close: a list from inside the
// panel takes the manager's one menu, dropping the column's first.
const GRACE_MS = 150;
// On the panel's page while such a list covers the column.
const LIST_MARK = "data-ds-sidecar-list";
const WIDE = { open: "QamFriendsExpanded", closed: "QamFriendsHidden" };
const CLIENT_ORIGIN = "https://steamloopback.host";

const RULES = `
.deck-shelves-qam-sidecar { position: fixed; left: 348px; top: 14px; width: 503px; height: 440px;
  background: transparent; border-left: 1px solid rgba(255, 255, 255, 0.06); padding: 0; z-index: 5;
  box-sizing: border-box; }
:has(> [data-ds-sidecar-menu]) { overflow: visible !important; transform: none !important; }
.ModalOverlayBackground:has(~ .ModalOverlayContent [data-ds-sidecar-menu]),
[${LIST_MARK}="1"] .ModalOverlayBackground { backdrop-filter: none !important;
  background: transparent !important; }
.ds-sidecar-title { position: absolute; top: 0; left: 0; right: 0; height: 40px;
  padding: 4px 16px 4px 10px; display: flex; align-items: center; gap: 8px; font-weight: 700;
  font-size: 18px; color: #ffffff; letter-spacing: 0.3px; background: transparent;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06); box-sizing: border-box; z-index: 2; }
.ds-sidecar-tabs { display: flex; align-items: center; gap: 4px; flex: 1 1 auto; min-width: 0; }
.ds-sidecar-tab { display: inline-flex; align-items: center; gap: 6px; height: 34px;
  padding: 0 12px; border-radius: 17px; font-size: 12px; font-weight: 700; letter-spacing: 0.5px;
  text-transform: uppercase; color: #dcdedf; background: transparent; }
.ds-sidecar-tab[data-active="1"] { color: #ffffff; background: rgba(255, 255, 255, 0.15); }
.ds-sidecar-back { display: inline-flex; align-items: center; justify-content: center; width: 36px;
  height: 32px; flex: 0 0 auto; border-radius: var(--ds-radius-sm, 4px);
  background: rgba(255, 255, 255, 0.08); color: #ffffff; cursor: pointer; user-select: none; }
.ds-sidecar-back.gpfocus, .ds-sidecar-back:focus, .ds-sidecar-back:focus-within {
  background: rgba(255, 255, 255, 0.2); outline: 2px solid rgba(255, 255, 255, 0.45);
  outline-offset: -2px; }
.ds-sidecar-body { position: absolute; top: 40px; left: 0; right: 0; bottom: 16px; overflow-y: auto;
  padding: 16px; box-sizing: border-box; }
`;

// Where the port has no focus target, the column only draws.
function PlainFocus(props: FocusProps) {
  return (
    <div className={props.className} title={props.title}>
      {props.children}
    </div>
  );
}

// The port's component is a function or one of React's wrapper objects.
const isComponent = (value: unknown): value is Frame["Focus"] => isObject(value);

// The focus target is looked up at each draw: the port may find the client's after the column was
// made.
function focusOf(given: () => unknown): Frame["Focus"] {
  return function ColumnFocus(props: FocusProps) {
    const found = given();
    const Focus = isComponent(found) ? found : PlainFocus;
    return <Focus {...props} />;
  };
}

// The panel's box as the client's tree holds it: its window's size, and the width the narrow
// panel shows, kept from a read made before the column widened it.
function boxOf(places: ClientPlaces) {
  let narrow: number | undefined;
  return {
    read() {
      if (!places.quickAccess) void places.read();
    },
    edges(): Edges | undefined {
      const measure = places.quickAccess?.measure();
      if (!measure) return undefined;
      narrow = measure.narrow ?? narrow;
      return { ...measure.window, narrow };
    },
    subscribe: (listener: () => void) => places.subscribe(listener),
  };
}

// Asks the client to widen the panel, as the friends' chat does; the answer narrows it again.
function widened(anchor: Element): () => void {
  const tell = (message: string) => {
    const opener = anchor.ownerDocument.defaultView?.opener;
    try {
      opener?.postMessage({ message }, CLIENT_ORIGIN);
    } catch {
      // A panel window without an opener that takes messages stays narrow.
    }
  };
  tell(WIDE.open);
  return () => tell(WIDE.closed);
}

function cover(anchor: Element, on: boolean): void {
  const page = anchor.ownerDocument.documentElement;
  if (on) page.setAttribute(LIST_MARK, "1");
  else page.removeAttribute(LIST_MARK);
}

// The column's menu while it shows, and whether a list from inside the panel covers it.
interface Shown {
  readonly menus: PanelMenus;
  readonly menu: PanelMenu;
  readonly anchor: Element;
  readonly column: Column;
  covered: boolean;
  /** A drop of the column's menu, waiting to count as a close. */
  pending?: ReturnType<typeof setTimeout>;
}

function covering(s: Shown, on: boolean): void {
  s.covered = on;
  cover(s.anchor, on);
}

// The focus leaves the column with its menu, so it is kept at the first sign of either.
function rememberOnce(s: Shown): void {
  if (!s.pending) s.column.resume = remember(s.column.body);
}

function settle(s: Shown): void {
  s.pending = undefined;
  const active = s.menus.active();
  if (active === s.menu.self) return;
  if (active) covering(s, true);
  else s.column.close();
}

function taken(s: Shown): void {
  rememberOnce(s);
  clearTimeout(s.pending);
  s.pending = undefined;
  covering(s, true);
}

function dropped(s: Shown): void {
  rememberOnce(s);
  s.pending ??= setTimeout(() => settle(s), GRACE_MS);
}

// Under a list the column waits; once the list is gone it shows again.
function uncovered(s: Shown, active: unknown): void {
  if (active) return;
  covering(s, false);
  s.menu.show();
}

function changed(s: Shown): void {
  const active = s.menus.active();
  if (active === s.menu.self) return;
  if (s.covered) uncovered(s, active);
  else if (active) taken(s);
  else dropped(s);
}

/** Shows the column as a menu of the panel's manager; undefined when the manager makes none. */
function asMenu(menus: PanelMenus, content: ReactNode, anchor: Element, column: Column) {
  const menu = menus.create(content, anchor);
  if (!menu) return undefined;
  const s: Shown = { menus, menu, anchor, column, covered: false };
  menu.show();
  const stop = menus.onChange(() => changed(s));
  return () => {
    stop();
    clearTimeout(s.pending);
    if (s.covered) cover(anchor, false);
    if (menus.active() === menu.self) menu.hide();
  };
}

export function sidecar(o: SidecarOptions) {
  const column: Column = {
    tabs: shared<readonly SidecarTab[]>([]),
    backLabel: shared<string | undefined>(undefined),
    opened: shared<{ readonly tab?: string } | undefined>(undefined),
    close: () => column.opened.set(undefined),
    resume: undefined,
    body: undefined,
  };
  const box = boxOf(o.places);
  // The settings, once the core has them: the gestures follow the user's combinations.
  let settings: () => Settings | undefined = () => undefined;
  const frame: Frame = {
    column,
    Focus: focusOf(o.focus),
    get codes() {
      return padCodes(o.codes());
    },
    box,
    allowed: (gesture) => keepsDefaultButton(settings() ?? {}, gesture),
    log: o.log,
  };
  // Read while the panel is still narrow: the column widens it.
  function openOn(tab?: string): void {
    if (!o.shown()) return;
    box.read();
    box.edges();
    column.opened.set({ tab });
  }

  const port: SidecarPort = {
    tabs(next, given) {
      column.tabs.set(next);
      column.backLabel.set(given?.backLabel);
      return () => {
        if (column.tabs.current() === next) column.tabs.set([]);
      };
    },
    open: openOn,
    close: () => column.close(),
    subscribeOpen(listener) {
      let open = column.opened.current() !== undefined;
      return column.opened.subscribe(() => {
        const now = column.opened.current() !== undefined;
        if (now === open) return;
        open = now;
        listener(now);
      });
    },
  };

  function shownAt(anchor: HTMLElement): () => void {
    return openGesture(anchor, frame.codes, openOn, () => frame.allowed("navSidecarOpen"));
  }

  function openAt(anchor: Element, inline: (on: boolean) => void): () => void {
    const content = (
      <div data-ds-sidecar-menu="1">
        <ColumnFrame frame={frame} main={anchor} />
      </div>
    );
    const menus = panelMenus(anchor);
    const shown = menus && asMenu(menus, content, anchor, column);
    const stop = shown ?? inlineAt(anchor, inline);
    return () => {
      stop();
      column.resume = undefined;
    };
  }

  function inlineAt(anchor: Element, inline: (on: boolean) => void): () => void {
    inline(true);
    const narrow = widened(anchor);
    return () => {
      narrow();
      inline(false);
    };
  }

  /** Drawn after the panel in each body; only the body on screen opens the column. */
  function Beside({ anchor, shown }: { readonly anchor: HTMLElement; readonly shown: boolean }) {
    const open = useSyncExternalStore(column.opened.subscribe, () => !!column.opened.current());
    const [inline, setInline] = useState(false);
    useEffect(() => (shown ? shownAt(anchor) : undefined), [anchor, shown]);
    useEffect(() => (shown && open ? openAt(anchor, setInline) : undefined), [anchor, shown, open]);
    return (
      <>
        <style>{RULES}</style>
        {inline ? <ColumnFrame frame={frame} main={anchor} /> : null}
      </>
    );
  }

  return {
    port,
    Beside,
    /** Reads the settings from now on, for the gestures. */
    follow(read: () => Settings | undefined) {
      settings = read;
    },
    stop() {
      column.close();
    },
  };
}
