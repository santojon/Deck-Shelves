// Stand-ins for the client's Home and its recents row, drawn by React as the client draws them: the
// row holds the art behind it, a heading and the list of tiles, and both are memo components. With
// them, a router hook that keeps route patches and the loader's helper that wraps a function.
import { act, createElement as h, memo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { vi } from "vitest";

export const CLIENT_GAMES = [101, 102, 103];

type Patch = (props: unknown) => unknown;
type Handler = (args: unknown[], output: unknown) => unknown;

interface Shape {
  /** The row draws no list of tiles. */
  withoutList?: boolean;
}

export function clientHome(shape: Shape = {}) {
  const focused = vi.fn();
  function Art(props: { games: number[] }) {
    return h("div", { "data-art": props.games[0] });
  }
  function Tiles(props: { games: number[]; onItemFocus: (at: number) => void; showFeaturedItem: boolean }) {
    const tiles = props.games.map((appId, at) =>
      h("li", { key: appId, "data-appid": appId, tabIndex: 0, onFocus: () => props.onItemFocus(at) }),
    );
    return h("ul", { "data-featured": String(props.showFeaturedItem) }, tiles);
  }
  const list = h(Tiles, { games: CLIENT_GAMES, onItemFocus: focused, showFeaturedItem: false });
  const rowInner = vi.fn((_props: { autoFocus: boolean; showBackground: boolean }) =>
    h(
      "div",
      { className: "row" },
      h(Art, { games: CLIENT_GAMES }),
      h("div", null, h("h2", null, h("div", null, "Recent games")), shape.withoutList ? null : list),
    ),
  );
  const Row = memo(rowInner);
  const homeInner = vi.fn(() =>
    h("div", { className: "home" }, h("section", null, h(Row, { autoFocus: true, showBackground: true }))),
  );
  const Home = memo(homeInner);
  return { Home, Row, rowInner, homeInner, focused };
}

export function fakeRouter() {
  const patches = new Map<string, Patch>();
  return {
    patches,
    addPatch: vi.fn((path: string, patch: Patch) => {
      patches.set(path, patch);
      return patch;
    }),
    removePatch: vi.fn((path: string, patch: unknown) => {
      if (patches.get(path) === patch) patches.delete(path);
    }),
  };
}

/** The loader's helper: the property's function, then the handler with its output. */
export function afterPatch(holder: Record<string, unknown>, key: string, handler: Handler) {
  const original = holder[key] as (...args: unknown[]) => unknown;
  const wrapper = function (this: unknown, ...args: unknown[]) {
    return handler(args, original.apply(this, args));
  };
  holder[key] = wrapper;
  return {
    unpatch() {
      if (holder[key] === wrapper) holder[key] = original;
    },
  };
}

/** The client's global object, with the error listeners a test can call. */
export function fakeScope(more: Record<string, unknown> = {}) {
  const heard = new Map<string, Set<(event: unknown) => void>>();
  return {
    ...more,
    heard,
    addEventListener(kind: string, listener: (event: unknown) => void) {
      heard.set(kind, new Set([...(heard.get(kind) ?? []), listener]));
    },
    removeEventListener(kind: string, listener: (event: unknown) => void) {
      heard.get(kind)?.delete(listener);
    },
    /** Sends an uncaught error to every listener of its kind. */
    fail(kind: string, event: unknown) {
      for (const listener of [...(heard.get(kind) ?? [])]) listener(event);
    },
    listening: () => [...heard.values()].reduce((count, set) => count + set.size, 0),
  };
}

/** The Home as the router draws it: the route patches run over its element, then React draws it. */
export async function drawHome(router: ReturnType<typeof fakeRouter>, element: ReactNode) {
  const patch = router.patches.get("/library/home");
  const routed = (patch ? patch({ path: "/library/home", children: element }) : { children: element }) as {
    children: ReactNode;
  };
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () => root.render(routed.children));
  return {
    container,
    games: () => Array.from(container.querySelectorAll("li"), (li) => Number(li.dataset.appid)),
    heading: () => container.querySelector("h2")?.textContent,
    art: () => container.querySelector("[data-art]")?.getAttribute("data-art"),
    featured: () => container.querySelector("ul")?.dataset.featured,
    unmount: () => act(async () => root.unmount()),
  };
}
