// The moves between pages, the client's side menus and the focus on the Home, as the core asks for
// them. The focus moves are the Home binding's; pages and menus go through the client's controller
// window.
import type { Logger, NavigationPort } from "@deck-shelves/core";
import type { Client } from "../client/client";
import { menuOpen } from "../client/windows";
import type { HomeFocus } from "./home/focus";
import { guarded } from "./shape";

/** The edition's moves between pages, and its closing of the client's side menus. */
export interface PageMoves {
  open(path: string): void;
  back(): void;
  closeMenus(): void;
}

/** The moves go through the client's controller window, its router and its side menus. */
export function pageMovesOf(client: Pick<Client, "main">): PageMoves {
  const { main } = client;
  return {
    open: (path) => void main.open(path),
    back: () => void main.back(),
    closeMenus: () => void main.closeSideMenus(),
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
