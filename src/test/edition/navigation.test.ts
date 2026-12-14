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

function bound(given: { menus?: Menus; library?: unknown } = {}) {
  const focus = { ask: vi.fn(), restore: vi.fn() };
  const client = clientWith(given.menus);
  const from = { client, navigation: pageMovesOf(client, given.library), focus };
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
  it("are closed through the client's own record before the loader's navigation", () => {
    const menus = { CloseSideMenus: vi.fn() };
    const lent = { CloseSideMenus: vi.fn() };
    bound({ menus, library: { Navigation: lent } }).port.closeMenus();
    expect(menus.CloseSideMenus).toHaveBeenCalledTimes(1);
    expect(lent.CloseSideMenus).not.toHaveBeenCalled();
  });

  it("are closed through the loader's navigation where the client keeps no record", () => {
    const lent = { CloseSideMenus: vi.fn() };
    bound({ library: { Navigation: lent } }).port.closeMenus();
    expect(lent.CloseSideMenus).toHaveBeenCalledTimes(1);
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
        navigation: pageMovesOf(clientOf({}), undefined),
        focus: { ask: vi.fn(), restore: vi.fn() },
      },
      quietLog,
    );
    expect(port.menusOpen?.()).toBe(false);
  });
});

describe("the Navigation port in the edition's bindings", () => {
  it("is bound with every member, over the loader's navigation", () => {
    const fake = fakeLoader();
    const bound = bindings(fake.loader, quietLog, fakeClient().scope);
    const { navigation } = bound.ports;
    expect(Object.keys(navigation ?? {}).sort()).toEqual(
      ["closeMenus", "focusApp", "focusRecents", "focusRow", "menusOpen", "restore"].sort(),
    );
    navigation?.closeMenus();
    expect(fake.navigation).toEqual(["close menus"]);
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

  it("go through the client's own window before the loader's navigation", () => {
    const moves = { Navigate: vi.fn(), NavigateBack: vi.fn() };
    const lent = { Navigate: vi.fn(), NavigateBack: vi.fn() };
    const navigation = pageMovesOf(clientRouting(moves), { Navigation: lent });
    navigation.open("/library");
    navigation.back();
    expect(moves.Navigate).toHaveBeenCalledWith("/library");
    expect(moves.NavigateBack).toHaveBeenCalledTimes(1);
    expect(lent.Navigate).not.toHaveBeenCalled();
    expect(lent.NavigateBack).not.toHaveBeenCalled();
  });

  it("go through the loader's navigation where the client offers no move", () => {
    const lent = { Navigate: vi.fn(), NavigateBack: vi.fn() };
    const navigation = pageMovesOf(clientRouting(), { Navigation: lent });
    navigation.open("/library");
    navigation.back();
    expect(lent.Navigate).toHaveBeenCalledWith("/library");
    expect(lent.NavigateBack).toHaveBeenCalledTimes(1);
  });

  it("do nothing, with no throw, where neither gives a way", () => {
    const navigation = pageMovesOf(clientRouting(), undefined);
    expect(() => navigation.open("/library")).not.toThrow();
    expect(() => navigation.back()).not.toThrow();
  });
});
