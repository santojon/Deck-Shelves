// The moves between pages, the client's side menus and the focus on the Home, as the core asks for
// them. The focus moves are the Home binding's; pages and menus go through the client's controller
// window.
import type { Logger, NavigationPort } from "@deck-shelves/core";
import type { WindowMove } from "@open-gaming-tools/steam";
import type { Client } from "../client/client";
import { menuOpen } from "../client/windows";
import type { HomeFocus } from "./home/focus";
import { guarded, memberOf, methodOf } from "./shape";

/** The edition's moves between pages, and its closing of the client's side menus. */
export interface PageMoves {
  open(path: string): void;
  back(): void;
  closeMenus(): void;
}

// Where the window gives no move, the loader's navigation, from its library, makes it.
const LENT_WHEN = new Set<string>(["not-offered", "no-window"]);

// A move the window refuses or cannot make, with no lent one to stand in, is told with the
// window's reason.
function orLent(log: Logger, what: string, move: WindowMove, lent?: () => void): void {
  if (move.ok) return;
  if (lent && LENT_WHEN.has(move.reason)) lent();
  else log.warn(what, { reason: move.reason });
}

/** The moves go through the client's controller window, its router and its side menus; the
 *  loader's navigation serves only where the window gives none. */
export function pageMovesOf(
  client: Pick<Client, "main">,
  library: unknown,
  log: Logger,
): PageMoves {
  const { main } = client;
  const lent = memberOf(library, "Navigation");
  const move = (name: string, ...args: unknown[]) => {
    const method = methodOf(lent, name);
    return method && (() => void method(...args));
  };
  return {
    open: (path) => orLent(log, "the page was not opened", main.open(path), move("Navigate", path)),
    back: () => orLent(log, "the page was not left", main.back(), move("NavigateBack")),
    closeMenus: () =>
      orLent(log, "the side menus were not closed", main.closeSideMenus(), move("CloseSideMenus")),
  };
}

export interface NavigationSources {
  readonly client: Pick<Client, "main">;
  readonly navigation: Pick<PageMoves, "closeMenus">;
  /** The focus on the Home's area and on the client's recents row. */
  readonly focus: Pick<HomeFocus, "ask" | "restore">;
}

export function navigationPort(from: NavigationSources, log: Logger): NavigationPort {
  const { focus } = from;
  return {
    focusRow: (rowId) => focus.ask({ row: rowId }),
    focusApp: (rowId, appId) => focus.ask({ row: rowId, appId }),
    restore: () => focus.restore(),
    closeMenus: () =>
      void guarded(log, "the side menus were not closed", () => from.navigation.closeMenus()),
    focusRecents: (appId) => focus.ask({ recents: true, appId }),
    menusOpen: () => menuOpen(from.client.main),
  };
}
