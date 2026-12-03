// The window the client draws its controller interface in, where the Home is, with the client's
// own router and side menus for that window. All are looked up at each read: the client makes
// them after it starts, and can make them again.
import type { Logger } from "@deck-shelves/core";
import { guarded, isObject, memberOf, methodOf } from "../ports/shape";
import type { Client } from "./client";
import { numberOf, textOf } from "./values";

export interface MainWindow {
  readonly view: Window;
  /** The client's router: where it is, and its notice of each move. */
  readonly router: unknown;
  /** The client's record of its side menus: the Quick Access menu and the main one. */
  readonly menus: unknown;
  /** What runs the on-screen keyboard over that window. */
  readonly keyboard: unknown;
}

const HOME_PATH = "/library/home";

const isWindow = (value: unknown): value is Window =>
  isObject(value) && isObject(memberOf(value, "document"));

export function mainWindowOf(client: Pick<Client, "windows">): MainWindow | undefined {
  const main = memberOf(memberOf(client.windows, "WindowStore"), "GamepadUIMainWindowInstance");
  const view = memberOf(main, "BrowserWindow");
  if (!isWindow(view)) return undefined;
  return {
    view,
    router: memberOf(main, "m_history"),
    menus: memberOf(main, "m_MenuStore"),
    keyboard: memberOf(main, "m_VirtualKeyboardManager"),
  };
}

/** The path the router is at, or undefined when it does not tell. */
export const pathOf = (router: unknown): string | undefined =>
  textOf(memberOf(memberOf(router, "location"), "pathname"));

/** Hears the router move; the answer stops it. A router that tells nothing is not heard. */
export function routeNotices(router: unknown, heard: () => void, log: Logger): () => void {
  const off = guarded(log, "the client's router is not heard", () =>
    methodOf(router, "listen")?.(heard),
  );
  return () =>
    void guarded(log, "the client's router is still heard", () =>
      typeof off === "function" ? off() : undefined,
    );
}

/** The page of the controller interface. On a computer the client's desktop interface takes the
 *  same window, with another body, and has no Home. */
export function pageOf(main: MainWindow | undefined): Document | undefined {
  const page = main?.view.document;
  return page?.body && !page.body.classList.contains("DesktopUI") ? page : undefined;
}

/** Whether the router is at the Home. A router that tells nothing leaves the Home possible. */
export function atHome(main: MainWindow | undefined): boolean {
  const path = main && pathOf(main.router);
  return path === undefined || path.startsWith(HOME_PATH);
}

/** Whether a side menu is open over the window; closed when the client does not say. */
export function menuOpen(main: MainWindow | undefined): boolean {
  const open = numberOf(memberOf(main?.menus, "m_eOpenSideMenu"));
  return open !== undefined && open !== 0;
}

/**
 * Listens on the window of the controller interface, in the capture phase: the client handles the
 * pad and the keys there first. `follow` moves the listeners to the window the client has now.
 */
export function onMainWindow(
  client: Pick<Client, "windows">,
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
      const now = mainWindowOf(client)?.view;
      if (now === view) return;
      off();
      if (typeof now?.addEventListener === "function") on(now);
    },
    stop: off,
  };
}
