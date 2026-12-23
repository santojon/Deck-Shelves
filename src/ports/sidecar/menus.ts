// The Quick Access panel keeps a menu manager it does not register with its window: the client's
// menu call lands on the main window, and the panel steps aside while that menu shows. A menu of
// the panel's own manager stays inside, and the client widens the panel while it shows.
import { ancestorsOf, hookStates, recordOf, walk } from "@open-gaming-tools/steam/engine";
import { tried } from "../../client/values";
import { isObject, memberOf, methodOf } from "../shape";

/** One menu of the panel's manager. */
export interface PanelMenu {
  /** The manager's own object, which it names as the active menu while this one shows. */
  readonly self: object;
  show(): void;
  hide(): void;
}

export interface PanelMenus {
  /** The menu the manager shows now, if any. */
  active(): unknown;
  /** Hears the manager change menus; the answer stops it. */
  onChange(listener: () => void): () => void;
  create(content: unknown, anchor: Element): PanelMenu | undefined;
}

// How far above the element's record the panel's host is looked for, and how many records below
// the host are looked at.
const UP = 149;
const DOWN = 4000;

const has = (value: unknown, name: string) => isObject(value) && name in value;

const isManager = (value: unknown) =>
  has(value, "m_ActiveMenu") &&
  has(value, "m_callbacksMenusChanged") &&
  typeof memberOf(value, "CreateContextMenuInstance") === "function";

// A manager is a hook's value, or the value a reference hook holds.
const managerIn = (record: unknown): unknown =>
  hookStates(record)
    .flatMap((value) => [value, memberOf(value, "current")])
    .find(isManager);

// The panel's host keeps its browser view and that view's window; above it is the main window.
const isPanelHost = (record: unknown) =>
  hookStates(record).some(
    (value) => has(value, "m_browserView") && has(value, "m_viewWindow"),
  );

function hostOf(element: Element): unknown {
  const record = recordOf(element);
  return record ? [record, ...ancestorsOf(record, UP)].find(isPanelHost) : undefined;
}

// The host's own subtree only: its siblings belong to the main window.
function managerBelow(host: unknown): unknown {
  let manager: unknown;
  walk(
    host,
    (record) => {
      manager = managerIn(record);
      return manager !== undefined;
    },
    DOWN,
  );
  return manager;
}

function menuOf(made: unknown): PanelMenu | undefined {
  if (!isObject(made)) return undefined;
  return {
    self: made,
    show: () => void methodOf(made, "Show")?.(),
    hide: () => void methodOf(made, "Hide")?.(),
  };
}

function menusOf(manager: unknown): PanelMenus {
  return {
    active: () => memberOf(manager, "ActiveMenu"),
    onChange(listener) {
      const changes = memberOf(manager, "OnMenusChanged");
      const handle = tried(() => methodOf(changes, "Register")?.(listener));
      return () => void tried(() => methodOf(handle, "Unregister")?.());
    },
    create(content, anchor) {
      const make = methodOf(manager, "CreateContextMenuInstance");
      return menuOf(tried(() => make?.(content, anchor, undefined, undefined, {})));
    },
  };
}

/** The menu manager of the Quick Access panel the element is in, or none. */
export function panelMenus(element: Element): PanelMenus | undefined {
  const manager = tried(() => {
    const host = hostOf(element);
    return host ? managerBelow(host) : undefined;
  });
  return manager ? menusOf(manager) : undefined;
}
