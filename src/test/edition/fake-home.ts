// A stand-in for the window the client draws its Home in: a page of its own with the Home's
// scrolling box, the block of the recents row, the block of the tabs, and the client's router.
import { act, createElement, Fragment, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { clientOf } from "../../client/client";
import { itemsOf } from "../../client/values";
import { memberOf } from "../../ports/shape";

export const TEXTS = {
  "#LibraryHome_RecentGames": "Jogos recentes",
  "#Showcase_RecentGames": "Jogos recentes",
  "#Showcase_CurrentGame": "Jogo atual",
  "#HomeTab_WhatsNew": "Novidades",
  "#HomeTab_Friends": "Amigos",
  "#HomeTab_Recommended": "Recomendados",
};

export const ROOT = "#deck-shelves-home-root";

interface Box {
  width: number;
  height: number;
  left?: number;
  /** The height of the card's image. */
  art?: number;
}

/** jsdom lays nothing out, so an element is given the box a client would. */
export function sized<T extends HTMLElement>(el: T, box: Box): T {
  const left = box.left ?? 0;
  Object.defineProperty(el, "offsetWidth", { configurable: true, value: box.width });
  Object.defineProperty(el, "offsetHeight", { configurable: true, value: box.height });
  el.getBoundingClientRect = () => new DOMRect(left, 0, box.width, box.height);
  return el;
}

/** One of the client's cards: a link by its role, holding its art. */
export function clientCard(page: Document, box: Box): HTMLElement {
  const card = sized(page.createElement("div"), box);
  card.setAttribute("role", "link");
  card.append(sized(page.createElement("img"), { width: box.width, height: box.art ?? 0 }));
  return card;
}

export function fakeHome(options: { label?: string; path?: string } = {}) {
  // A frame with no size of its own is 300 by 150: the client's window gets the test page's size.
  const frame = Object.assign(document.createElement("iframe"), { width: "1024", height: "768" });
  document.body.append(frame);
  const view = frame.contentWindow as Window;
  const page = view.document;
  const make = (tag: string, ...children: Node[]) => {
    const el = page.createElement(tag);
    el.append(...children);
    return el;
  };
  const holder = page.body.appendChild(make("div"));
  const label = options.label ?? TEXTS["#LibraryHome_RecentGames"];

  function built() {
    // The recents row: a title, and the grid that carries the client's name for the row.
    const grid = make("div");
    grid.setAttribute("role", "grid");
    grid.setAttribute("aria-label", label);
    const title = make("h2");
    title.textContent = label;
    const recents = make("div", title, make("div", grid));

    const tab = make("div");
    tab.setAttribute("role", "tab");
    tab.textContent = TEXTS["#HomeTab_WhatsNew"];
    const list = make("div", tab);
    list.setAttribute("role", "tablist");
    const tabs = make("div", list);

    const box = make("div", recents, tabs);
    box.style.overflowY = "auto";
    holder.append(box);
    return { box, recents, grid, tabs };
  }
  let now = built();

  const heard = new Set<() => void>();
  const router = {
    location: { pathname: options.path ?? "/library/home" },
    listen(listener: () => void) {
      heard.add(listener);
      return () => heard.delete(listener);
    },
  };

  return {
    view,
    page,
    router,
    get box() {
      return now.box;
    },
    get recents() {
      return now.recents;
    },
    get grid() {
      return now.grid;
    },
    get tabs() {
      return now.tabs;
    },
    /** What the client's global object holds for its windows. */
    store: {
      WindowStore: { GamepadUIMainWindowInstance: { BrowserWindow: view, m_history: router } },
    },
    listening: () => heard.size,
    /** Moves the client's router, which tells whoever listens. */
    go(path: string) {
      router.location.pathname = path;
      for (const listener of [...heard]) listener();
    },
    /** The client takes its Home out of the page; the answer puts the same one back. */
    leave() {
      const { box } = now;
      box.remove();
      return () => void holder.append(box);
    },
    /** The client builds its Home anew, in place of the one it had. */
    build() {
      now.box.remove();
      now = built();
    },
    /** Lets the page's next frame run, and the one after for what the first one asked. */
    frame: () =>
      act(async () => {
        await new Promise<void>((done) => view.requestAnimationFrame(() => done()));
        await new Promise<void>((done) => view.requestAnimationFrame(() => done()));
      }),
    root: () => page.querySelector<HTMLElement>(ROOT),
    close: () => frame.remove(),
  };
}

export type FakeHome = ReturnType<typeof fakeHome>;

/** Draws the components a loader was handed, as the loader does in the client's own tree. */
export async function loaderTree(components: ReadonlyMap<string, () => ReactNode>) {
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  const draw = () =>
    act(async () =>
      root.render(
        createElement(
          Fragment,
          null,
          [...components].map(([name, component]) => createElement(component, { key: name })),
        ),
      ),
    );
  await draw();
  return { draw, leave: () => act(async () => root.unmount()) };
}

/** What the Home's binding reads of a client: a game runs while the client lists one. */
export function readOf(scope: object) {
  const client = clientOf(scope);
  const running = () => itemsOf(memberOf(client.windows, "RunningApps")).length > 0;
  return { client, scope, gameRunning: running };
}
