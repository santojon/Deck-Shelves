// @vitest-environment jsdom
import type { HostUiPort } from "@shelveslabs/ui";
import { describe, expect, it, vi } from "vitest";
import { clientOf } from "../../client/client";
import { bindings } from "../../ports";
import { navigationPort, pageMovesOf } from "../../ports/navigation";
import { fakeClient } from "./fake-client";
import { fakeLoader, quietLog } from "./fake-loader";
import { fakeNavigation } from "./fake-navigation";

type Menus = Record<string, unknown>;

// The client's window of the controller interface, with what it records of its side menus.
const clientWith = (menus?: Menus) =>
  clientOf({
    SteamUIStore: {
      WindowStore: {
        GamepadUIMainWindowInstance: { BrowserWindow: window, m_MenuStore: menus },
      },
    },
  });

function bound(given: { menus?: Menus } = {}) {
  const focus = { ask: vi.fn(), restore: vi.fn() };
  const client = clientWith(given.menus);
  const from = { client, navigation: pageMovesOf(client, undefined, quietLog), focus };
  return { focus, port: navigationPort(from, quietLog) };
}

describe("the focus the core asks for", () => {
  it("is asked of the Home as a row, a card, the client's recents row and one of its tiles", () => {
    const { focus, port } = bound();
    port.focusRow("first");
    port.focusApp("first", 20);
    port.focusRecents?.();
    port.focusRecents?.(70);
    expect(focus.ask.mock.calls.map(([target]) => target)).toEqual([
      { row: "first" },
      { row: "first", appId: 20 },
      { recents: true, appId: undefined },
      { recents: true, appId: 70 },
    ]);
  });

  it("is put back where it was through the Home", () => {
    const { focus, port } = bound();
    port.restore();
    expect(focus.restore).toHaveBeenCalledTimes(1);
  });
});

describe("the client's side menus", () => {
  it("are closed through the client's own record", () => {
    const menus = { CloseSideMenus: vi.fn() };
    bound({ menus }).port.closeMenus();
    expect(menus.CloseSideMenus).toHaveBeenCalledTimes(1);
  });

  it("are left alone, with no throw, where nothing closes them or the call fails", () => {
    expect(() => bound().port.closeMenus()).not.toThrow();
    const failing = {
      CloseSideMenus() {
        throw new Error("no menus");
      },
    };
    expect(() => bound({ menus: failing }).port.closeMenus()).not.toThrow();
  });

  it.each([
    [2, true],
    [1, true],
    [0, false],
    ["2", false],
    [undefined, false],
  ])("read the client's own number of the open one: %s is open %s", (number, open) => {
    expect(bound({ menus: { m_eOpenSideMenu: number } }).port.menusOpen?.()).toBe(open);
  });

  it("read as closed on a client with no window or no record of them", () => {
    expect(bound().port.menusOpen?.()).toBe(false);
    const port = navigationPort(
      {
        client: clientOf({}),
        navigation: pageMovesOf(clientOf({}), undefined, quietLog),
        focus: { ask: vi.fn(), restore: vi.fn() },
      },
      quietLog,
    );
    expect(port.menusOpen?.()).toBe(false);
  });
});

describe("the Navigation port in the edition's bindings", () => {
  it("is bound with every member, over the client's window", () => {
    const bound = bindings(fakeLoader().loader, quietLog, fakeClient().scope);
    const { navigation } = bound.ports;
    expect(Object.keys(navigation ?? {}).sort()).toEqual(
      ["closeMenus", "focusApp", "focusRecents", "focusRow", "menusOpen", "restore"].sort(),
    );
    expect(() => navigation?.closeMenus()).not.toThrow();
    bound.stop();
  });

  it("comes with the focus move the UI library asks the client's navigation for", () => {
    const bound = bindings(fakeLoader().loader, quietLog, fakeClient().scope);
    const components: HostUiPort = bound.ports.ui?.components ?? {};
    const { focus } = components;
    const row = document.body.appendChild(document.createElement("div"));
    fakeNavigation().node(row);
    expect(focus?.moveTo?.(row)).toBe(true);
    expect(document.activeElement).toBe(row);
    expect(focus?.moveTo?.(document.body.appendChild(document.createElement("div")))).toBe(false);
    bound.stop();
    document.body.replaceChildren();
  });
});

describe("the client's router moves", () => {
  const clientRouting = (moves?: Record<string, unknown>) =>
    clientOf({
      SteamUIStore: {
        WindowStore: { GamepadUIMainWindowInstance: { BrowserWindow: window, ...moves } },
      },
    });

  it("go through the client's own window", () => {
    const moves = { Navigate: vi.fn(), NavigateBack: vi.fn() };
    const warn = vi.fn();
    const navigation = pageMovesOf(clientRouting(moves), undefined, { ...quietLog, warn });
    navigation.open("/library");
    navigation.back();
    expect(moves.Navigate).toHaveBeenCalledWith("/library");
    expect(moves.NavigateBack).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it("fall to the loader's navigation where the client offers no move", () => {
    const lent = { Navigate: vi.fn(), NavigateBack: vi.fn(), CloseSideMenus: vi.fn() };
    const warn = vi.fn();
    const navigation = pageMovesOf(clientRouting(), { Navigation: lent }, { ...quietLog, warn });
    navigation.open("/library");
    navigation.back();
    navigation.closeMenus();
    expect(lent.Navigate).toHaveBeenCalledWith("/library");
    expect(lent.NavigateBack).toHaveBeenCalledTimes(1);
    expect(lent.CloseSideMenus).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it("leave the loader's navigation alone while the window moves", () => {
    const moves = { Navigate: vi.fn() };
    const lent = { Navigate: vi.fn() };
    pageMovesOf(clientRouting(moves), { Navigation: lent }, quietLog).open("/library");
    expect(moves.Navigate).toHaveBeenCalledWith("/library");
    expect(lent.Navigate).not.toHaveBeenCalled();
  });

  it("read the loader's navigation only when a move is left unanswered", () => {
    const read = vi.fn(() => ({ Navigate: vi.fn() }));
    const library = Object.defineProperty({}, "Navigation", { get: read });
    const moves = { Navigate: vi.fn() };
    pageMovesOf(clientRouting(moves), library, quietLog).open("/library");
    expect(read).not.toHaveBeenCalled();
    pageMovesOf(clientRouting(), library, quietLog).open("/library");
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("tell the window's reason, with no throw, where neither offers a move", () => {
    const warn = vi.fn();
    const navigation = pageMovesOf(clientRouting(), undefined, { ...quietLog, warn });
    expect(() => navigation.open("/library")).not.toThrow();
    expect(() => navigation.back()).not.toThrow();
    expect(() => navigation.closeMenus()).not.toThrow();
    const reason = { reason: expect.any(String) };
    expect(warn).toHaveBeenCalledWith("the page was not opened", reason);
    expect(warn).toHaveBeenCalledWith("the page was not left", reason);
    expect(warn).toHaveBeenCalledWith("the side menus were not closed", reason);
  });
});
