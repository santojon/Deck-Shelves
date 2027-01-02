// @vitest-environment jsdom
import type { Host } from "@deck-shelves/core/integrations";
import { act } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEdition } from "../../edition";
import { bindDom } from "./client-dom";
import { fakeClient, type FakeOverview } from "./fake-client";
import { clientCard, type FakeHome, fakeHome, loaderTree, TEXTS } from "./fake-home";
import { fakeLoader } from "./fake-loader";
import { BUTTONS, fakeNavigation, focusTarget, pad } from "./fake-navigation";
import { fakeWaits } from "./own-timers";
import { stepped, until } from "./until";

// The focus members the client has mounted, as the UI reader gives them, if a test sets them.
const mounted = vi.hoisted(() => ({ focus: undefined as object | undefined }));

vi.mock("@open-gaming-tools/steam", async (original) => {
  const real = await original<typeof import("@open-gaming-tools/steam")>();
  return {
    ...real,
    createClientUi: (options: Parameters<typeof real.createClientUi>[0]) => {
      const ui = real.createClientUi(options);
      return {
        get map() {
          return mounted.focus ? { ...ui.map, focus: mounted.focus } : ui.map;
        },
        read: () => ui.read(),
        report: () => ui.report(),
        subscribe: (listener: () => void) => ui.subscribe(listener),
      };
    },
  };
});

const installed = (appid: number, name: string) => ({
  appid,
  display_name: name,
  app_type: 1,
  installed: true,
  per_client_data: [{ clientid: "0", installed: true, display_status: 11 }],
});

const SHORTCUT = 1073741824;
const THERE = { clientid: "42", installed: true, display_status: 11 };
// Two games of other devices alone, one of them a shortcut, and one that is on both.
const ELSEWHERE = [
  { appid: 30, display_name: "Copper Tide", app_type: 1, installed: true, per_client_data: [THERE] },
  { appid: 40, display_name: "Dune Runner", app_type: SHORTCUT, installed: true, per_client_data: [THERE] },
  { ...installed(50, "Ember Vale"), remote_per_client_data: [THERE] },
];

const SHELF = {
  id: "installed",
  title: "Installed",
  enabled: true,
  source: { type: "filter", filter: { condition: { filter: "installed" } } },
  sort: "alphabetical",
};

let home: FakeHome;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(console, "info").mockImplementation(() => {});
  localStorage.clear();
  home = fakeHome();
});

afterEach(() => {
  mounted.focus = undefined;
  home.close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** The plugin started over a client that shows its Home, with the loader drawing its component. */
async function started(settings: Record<string, unknown>, more: FakeOverview[] = []) {
  const fake = fakeLoader({ settings: { enabled: true, shelves: [SHELF], ...settings } });
  const client = fakeClient({
    apps: [installed(20, "Brass Lantern"), installed(10, "Aurora Drift"), ...more],
    texts: TEXTS,
  });
  const scope: Host & Record<string, unknown> = {
    ...client.scope,
    SteamUIStore: home.store,
    App: { m_CurrentUser: { strSteamID: "76561198000000042" } },
  };
  bindDom({ createPortal });
  const plugin = startEdition(fake.loader, scope);
  // The core mounts its area once its settings are in; the loader then draws what it was handed.
  await until(stepped(fake.calls, "the core mounted the Home's area"));
  const tree = await loaderTree(fake.components);
  await until(stepped(fake.calls, "the Home's area was placed", "the Home's area is ready"));
  await home.frame();
  return { fake, client, plugin, tree };
}

const names = () =>
  Array.from(home.page.querySelectorAll('.ds-card[data-ds-card="game"]'), (card) =>
    card.getAttribute("aria-label"),
  );

describe("the plugin on the client's Home", () => {
  it("shows the core's shelves after the client's recents row", async () => {
    const { plugin, tree } = await started({});
    const root = home.root();
    expect(root?.previousElementSibling).toBe(home.recents);
    expect(root?.querySelector(".ds-shelf")?.getAttribute("data-shelfid")).toBe("installed");
    expect(names()).toEqual(["Aurora Drift", "Brass Lantern"]);
    expect(home.recents.style.display).toBe("");

    await act(async () => plugin.onDismount());
    await until(() => expect(home.root()).toBeNull());
    expect(home.page.querySelector(".ds-shelf")).toBeNull();
    await tree.leave();
  });

  // Remote Play location is on "only on another device" until the user picks another choice.
  it.each([
    ["installed", {}, ["Aurora Drift", "Brass Lantern", "Ember Vale"]],
    ["remotePlayLocation", {}, ["Copper Tide", "Dune Runner"]],
    ["remotePlayLocation", { mode: "remote-only" }, ["Copper Tide", "Dune Runner"]],
    ["remotePlayLocation", { mode: "remote" }, ["Copper Tide", "Dune Runner", "Ember Vale"]],
    ["remotePlayLocation", { mode: "both" }, ["Ember Vale"]],
    ["remotePlayLocation", { mode: "local-only" }, ["Aurora Drift", "Brass Lantern"]],
  ])("finds by %s %o the games of the devices it names, shortcuts included", async (filter, options, found) => {
    const source = { type: "filter", filter: { condition: { filter, options } } };
    const { plugin, tree } = await started({ shelves: [{ ...SHELF, source }] }, ELSEWHERE);
    expect(names()).toEqual(found);

    await act(async () => plugin.onDismount());
    await tree.leave();
  });

  it("hides the client's row and tabs when the settings say so", async () => {
    const { plugin, tree } = await started({ hideRecents: true, hideHomeTabs: true });
    expect(home.recents.style.display).toBe("none");
    expect(home.tabs.style.display).toBe("none");
    expect(
      home
        .root()
        ?.querySelector("[data-ds-client-recents]")
        ?.getAttribute("data-ds-client-recents"),
    ).toBe("hidden");

    await act(async () => plugin.onDismount());
    await until(() => expect(home.recents.style.display).toBe(""));
    expect(home.tabs.style.display).toBe("");
    await tree.leave();
  });
});

describe("the plugin's start after one that learned which shortcuts are installed", () => {
  const shortcut = (appid: number, name: string, here: boolean): FakeOverview => ({
    ...installed(appid, name),
    app_type: SHORTCUT,
    installed: here,
    per_client_data: [{ clientid: "0", installed: here, display_status: here ? 11 : 9 }],
  });
  const kept = () =>
    Object.keys(localStorage).some((key) => key.endsWith("known-shortcuts-v1"));

  // The client marks every shortcut as installed for a moment as it starts.
  it("draws the shelves before the client tells the shortcuts apart, and after", async () => {
    fakeWaits();
    const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
    const told = [shortcut(60, "Fern Hollow", true), shortcut(70, "Glass Reef", false)];
    const before = await started({}, told);
    await vi.waitFor(async () => {
      await wait(10_000);
      expect(kept()).toBe(true);
    });
    await act(async () => before.plugin.onDismount());
    await before.tree.leave();
    home.close();
    home = fakeHome();

    const early = [shortcut(60, "Fern Hollow", true), shortcut(70, "Glass Reef", true)];
    const { client, plugin, tree } = await started({}, early);
    const here = ["Aurora Drift", "Brass Lantern", "Fern Hollow"];
    expect(names()).toEqual(here);
    client.apps.set(70, shortcut(70, "Glass Reef", false));
    await wait(5_000);
    expect(names()).toEqual(here);

    await act(async () => plugin.onDismount());
    await tree.leave();
    vi.useRealTimers();
  });
});

describe("the focus on the plugin's Home", () => {
  // The client's focus target, with a navigation node, and its table of the pad's buttons.
  const withNavigation = () => {
    const navigation = fakeNavigation();
    mounted.focus = { FocusTarget: focusTarget(navigation), buttonCodes: BUTTONS };
    return navigation;
  };
  const card = (name: string) =>
    home.page.querySelector<HTMLElement>(`.ds-card[aria-label="${name}"]`) as HTMLElement;
  const focused = (element: () => Element | null) =>
    until(() => expect(home.page.activeElement).toBe(element()));

  it("starts on the first card of the first shelf when the client's row is hidden", async () => {
    const navigation = withNavigation();
    const { plugin, tree } = await started({ hideRecents: true });
    await focused(() => card("Aurora Drift"));
    expect(navigation.taken[0]).toBe(card("Aurora Drift"));

    await act(async () => plugin.onDismount());
    await tree.leave();
  });

  it("starts on the client's own row while that row shows", async () => {
    const tile = clientCard(home.page, { width: 134, height: 201, art: 201 });
    tile.querySelector("img")?.setAttribute("src", "/assets/70/library_600x900.jpg");
    tile.tabIndex = 0;
    home.grid.append(tile);
    const navigation = withNavigation();
    const { plugin, tree } = await started({});
    await focused(() => tile);
    expect(navigation.taken).toEqual([]);

    await act(async () => plugin.onDismount());
    await tree.leave();
  });

  it("opens the core's search over the Home, and B gives the focus back to the card", async () => {
    withNavigation();
    const settings = { hideRecents: true, contextSearchEnabled: true };
    const { plugin, tree } = await started(settings);
    await focused(() => card("Aurora Drift"));
    const first = card("Aurora Drift");
    await act(async () => {
      pad(first, "vgp_onbuttondown", { button: BUTTONS.BUMPER_LEFT });
      pad(first, "vgp_onbuttondown", { button: BUTTONS.BUMPER_RIGHT });
    });
    const field = () => home.page.querySelector("#deck-shelves-home-overlay input");
    await until(() => expect(field()).toBeTruthy());
    await focused(field);

    await act(async () => void pad(field() as Element, "vgp_oncancel"));
    expect(home.page.querySelector("#deck-shelves-home-overlay")).toBeNull();
    await focused(() => first);

    await act(async () => plugin.onDismount());
    await tree.leave();
  });
});

