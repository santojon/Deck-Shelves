// The window the client draws its controller interface in, where the Home is, read through the main
// window's reader. Its router, side menus and keyboard act on it, looked up at each move: the
// client makes the window after it starts, and can make it again.
import type { Logger } from "@deck-shelves/core";
import type { MainWindow } from "@open-gaming-tools/steam";
import { guarded, memberOf } from "../ports/shape";
import type { Client } from "./client";

/** The objects of the controller interface's window that act on it. */
export interface WindowControls {
  /** The client's router, which moves between pages. */
  readonly router: unknown;
  /** The client's record of its side menus: the Quick Access menu and the main one. */
  readonly menus: unknown;
  /** What runs the on-screen keyboard over that window. */
  readonly keyboard: unknown;
}

const HOME_PATH = "/library/home";

export function controlsOf(client: Pick<Client, "windows">): WindowControls | undefined {
  const main = memberOf(memberOf(client.windows, "WindowStore"), "GamepadUIMainWindowInstance");
  if (main === undefined) return undefined;
  return {
    router: memberOf(main, "m_history"),
    menus: memberOf(main, "m_MenuStore"),
    keyboard: memberOf(main, "m_VirtualKeyboardManager"),
  };
}

/** The page of the controller interface. On a computer the client's desktop interface takes the
 *  same window, with another body, and has no Home. */
export function pageOf(main: MainWindow): Document | undefined {
  const page = main.view()?.document;
  return page?.body && !page.body.classList.contains("DesktopUI") ? page : undefined;
}

/** Whether the router is at the Home. A router that tells nothing leaves the Home possible. */
export function atHome(main: MainWindow): boolean {
  const path = main.path();
  return path === undefined || path.startsWith(HOME_PATH);
}

/** Whether a side menu is open over the window; closed when the client does not say. */
export function menuOpen(main: MainWindow): boolean {
  const open = main.sideMenu();
  return open !== undefined && open !== 0;
}

/**
 * Listens on the window of the controller interface, in the capture phase: the client handles the
 * pad and the keys there first. `follow` moves the listeners to the window the client has now.
 */
export function onMainWindow(
  client: Pick<Client, "main">,
  names: readonly string[],
  heard: (event: Event) => void,
  log: Logger,
) {
  let view: Window | undefined;
  const run = (event: Event) =>
    void guarded(log, "a listener on the client's window failed", () => heard(event));
  const off = () => {
    for (const name of names) view?.removeEventListener(name, run, true);
    view = undefined;
  };
  const on = (now: Window) => {
    view = now;
    for (const name of names) now.addEventListener(name, run, { capture: true, passive: true });
  };
  return {
    follow(): void {
      const now = client.main.view();
      if (now === view) return;
      off();
      if (typeof now?.addEventListener === "function") on(now);
    },
    stop: off,
  };
}
