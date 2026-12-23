// The user leaving an app's page, where its art is set: the app's art is read again then, in case
// the client changed it without saying so.
import type { MainWindow } from "@open-gaming-tools/steam";

const APP_PAGE = /^\/library\/app\/(\d+)/;

export const appOfPage = (path: string | undefined) => {
  const found = path === undefined ? null : APP_PAGE.exec(path);
  return found ? Number(found[1]) : undefined;
};

/**
 * Hears the user leave an app's page for another page. `follow` moves to the window the client
 * has now: its notice stays with the window it was taken on.
 */
export function appPagesLeft(main: MainWindow, left: (appId: number) => void) {
  let view: Window | undefined;
  let shown = appOfPage(main.path());
  let unheard = () => {};
  const moved = () => {
    const now = appOfPage(main.path());
    if (shown !== undefined && shown !== now) left(shown);
    shown = now;
  };
  const listen = (now: Window | undefined) => (now ? main.subscribe(moved) : () => {});
  const follow = () => {
    const now = main.report().history ? main.view() : undefined;
    if (now === view) return;
    unheard();
    view = now;
    unheard = listen(now);
  };
  follow();
  return {
    follow,
    stop: () => unheard(),
  };
}
