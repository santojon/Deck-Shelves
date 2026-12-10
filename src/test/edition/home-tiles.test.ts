// @vitest-environment jsdom
import { act, createElement } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { homePort } from "../../ports/home";
import { appOf } from "../../ports/home/tiles";
import { fakeClient } from "./fake-client";
import { clientCard, type FakeHome, fakeHome, readOf, sized, TEXTS } from "./fake-home";
import { quietLog } from "./fake-loader";

let open: FakeHome[] = [];
let stops: (() => unknown)[] = [];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(async () => {
  for (const stop of stops) await stop();
  for (const home of open) home.close();
  open = [];
  stops = [];
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

// One of the client's tiles, told apart by nothing but what the test puts on it.
function tile(home: FakeHome, mark: (tile: HTMLElement) => void = () => {}): HTMLElement {
  const made = clientCard(home.page, { width: 134, height: 201, art: 201 });
  mark(made);
  return made;
}
const artAt = (path: string) => (made: HTMLElement) =>
  made.querySelector("img")?.setAttribute("src", `https://client.example${path}`);
const marked = (appId: number) => artAt(`/assets/${appId}/library_600x900.jpg`);

/** The Home with the area on it, drawn by the plugin's own root. */
async function shown(home: FakeHome) {
  open.push(home);
  const scope = {
    ...fakeClient({ texts: TEXTS }).scope,
    SteamUIStore: home.store,
    ReactDOM: { createRoot, createPortal },
  };
  const made = homePort({ ...readOf(scope), routerHook: {}, library: {}, codes: () => undefined }, quietLog);
  stops.push(() => act(async () => made.stop()));
  const handle = made.port.mount(() => createElement("div"), vi.fn());
  await act(async () => handle.ready());
  return { ...made, handle };
}

describe("the app a tile of the client's stands for", () => {
  it.each([
    ["the address of the client's copy of its art", artAt("/assets/70/library_600x900.jpg?c=3")],
    ["the address of the store's art", artAt("/steam/apps/70/library_600x900.jpg")],
  ])("is told by %s", (_, mark) => {
    const home = fakeHome();
    open.push(home);
    expect(appOf(tile(home, mark))).toBe(70);
  });

  it.each([
    ["nothing on it tells", () => {}],
    ["its art is an image of the user's own", artAt("/customimages/70p.png")],
  ])("is unknown when %s", (_, mark) => {
    const home = fakeHome();
    open.push(home);
    expect(appOf(tile(home, mark))).toBeUndefined();
  });
});

describe("the apps of the client's recents row", () => {
  it("are the row's tiles in the page's order, each app once", async () => {
    const home = fakeHome();
    home.grid.append(
      tile(home, marked(30)),
      tile(home, artAt("/assets/10/library_600x900.jpg")),
      tile(home),
      tile(home, marked(30)),
      tile(home, marked(20)),
    );
    const h = await shown(home);
    expect(h.port.recentsRow?.()).toEqual([30, 10, 20]);
  });

  it("leave out what is no tile: an element without art, or too small to be a card", async () => {
    const home = fakeHome();
    const bare = home.page.createElement("div");
    bare.setAttribute("role", "link");
    const small = tile(home, marked(50));
    sized(small, { width: 20, height: 20 });
    home.grid.append(bare, small, tile(home, marked(60)));
    const h = await shown(home);
    expect(h.port.recentsRow?.()).toEqual([60]);
  });

  it("are none before the area is on the Home, and none once it is removed", async () => {
    const home = fakeHome({ path: "/library/app/10" });
    home.grid.append(tile(home, marked(30)));
    const h = await shown(home);
    expect(h.port.recentsRow?.()).toEqual([]);
    home.go("/library/home");
    await home.frame();
    expect(h.port.recentsRow?.()).toEqual([30]);
    await act(async () => h.handle.remove());
    expect(h.port.recentsRow?.()).toEqual([]);
  });

  it("are none while the row is hidden", async () => {
    const home = fakeHome();
    home.grid.append(tile(home, marked(30)));
    const h = await shown(home);
    const show = h.port.hideNative?.("recents");
    expect(h.port.recentsRow?.()).toEqual([]);
    show?.();
    expect(h.port.recentsRow?.()).toEqual([30]);
  });

  it("are read off the row of the Home the client built again", async () => {
    const home = fakeHome();
    home.grid.append(tile(home, marked(30)));
    const h = await shown(home);
    home.leave();
    await home.frame();
    expect(h.port.recentsRow?.()).toEqual([]);
    home.build();
    home.grid.append(tile(home, marked(40)));
    await home.frame();
    expect(h.port.recentsRow?.()).toEqual([40]);
  });
});
