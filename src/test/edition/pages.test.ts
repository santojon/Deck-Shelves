// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { clientOf } from "../../client/client";
import { hostPagePort } from "../../ports/host-page";
import { pageMovesOf } from "../../ports/navigation";
import { pagesPort } from "../../ports/pages";
import { fakeLoader, quietLog } from "./fake-loader";

// The moves through a client's controller window that records each one.
function windowMoves() {
  const navigation: string[] = [];
  const main = {
    BrowserWindow: window,
    Navigate: (path: string) => navigation.push(`open ${path}`),
    NavigateBack: () => navigation.push("back"),
    m_MenuStore: { CloseSideMenus: () => navigation.push("close menus") },
  };
  const client = clientOf({ SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: main } } });
  return { navigation, moves: pageMovesOf(client, undefined, quietLog) };
}

describe("the pages", () => {
  it("register under the plugin's path and are removed by the answer", () => {
    const { loader, routes } = fakeLoader();
    const pages = pagesPort(loader.routerHook, windowMoves().moves, quietLog);
    const page = () => null;
    const remove = pages?.register("/deck-shelves/settings", page);
    expect(routes.get("/deck-shelves/settings")).toBe(page);
    remove?.();
    expect(routes.size).toBe(0);
  });

  it("refuse a path outside the plugin's own", () => {
    const { loader, routes } = fakeLoader();
    const warn = vi.fn();
    const pages = pagesPort(loader.routerHook, windowMoves().moves, { ...quietLog, warn });
    pages?.register("/library/home", () => null)();
    expect(routes.size).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("close the side menus before opening a page, and go back", () => {
    const { loader } = fakeLoader();
    const { navigation, moves } = windowMoves();
    const pages = pagesPort(loader.routerHook, moves, quietLog);
    pages?.open("/deck-shelves/about");
    pages?.back();
    expect(navigation).toEqual(["close menus", "open /deck-shelves/about", "back"]);
  });

  it("hold the recap under the plugin's path, opened with its year and left by going back", () => {
    const { loader, routes } = fakeLoader();
    const { navigation, moves } = windowMoves();
    const pages = pagesPort(loader.routerHook, moves, quietLog);
    const page = () => null;
    pages?.register("/deck-shelves/rewind", page);
    pages?.open("/deck-shelves/rewind");
    pages?.back();
    expect(routes.get("/deck-shelves/rewind")).toBe(page);
    expect(navigation).toEqual(["close menus", "open /deck-shelves/rewind", "back"]);
  });

  it("are absent while the loader gives no router hook", () => {
    expect(pagesPort(undefined, windowMoves().moves, quietLog)).toBeUndefined();
    expect(pagesPort({ addRoute: "no" }, windowMoves().moves, quietLog)).toBeUndefined();
  });

  it("keep a router hook that throws from the core", () => {
    const hook = {
      addRoute() {
        throw new Error("no router");
      },
      removeRoute() {},
    };
    const pages = pagesPort(hook, windowMoves().moves, quietLog);
    expect(() => pages?.register("/deck-shelves/settings", () => null)()).not.toThrow();
  });
});

describe("the host page", () => {
  const RELEASES = "https://example.test/releases";

  it("opens an address in the system's browser, and the releases for an update", () => {
    const opened: string[] = [];
    const client = { System: { OpenInSystemBrowser: (address: string) => opened.push(address) } };
    const port = hostPagePort(client, RELEASES, quietLog);
    port?.openAddress?.("https://example.test/docs");
    port?.open("updates");
    port?.open("logs");
    expect(opened).toEqual(["https://example.test/docs", RELEASES]);
    expect(port?.pages).toEqual(["updates"]);
  });

  it("is absent on a client that cannot open an address", () => {
    expect(hostPagePort(undefined, RELEASES, quietLog)).toBeUndefined();
    expect(hostPagePort({ System: {} }, RELEASES, quietLog)).toBeUndefined();
  });
});
