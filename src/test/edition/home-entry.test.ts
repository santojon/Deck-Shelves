// @vitest-environment jsdom
import type { Host } from "@deck-shelves/core/integrations";
import { act } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEdition } from "../../edition";
import { bindDom } from "./client-dom";
import { fakeClient } from "./fake-client";
import { clientCard, type FakeHome, fakeHome, loaderTree, TEXTS } from "./fake-home";
import { fakeLoader } from "./fake-loader";
import { BUTTONS, fakeNavigation, focusTarget, pad } from "./fake-navigation";

const installed = (appid: number, name: string) => ({
  appid,
  display_name: name,
  app_type: 1,
  installed: true,
});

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
  home.close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 30))));

/** The plugin started over a client that shows its Home, with the loader drawing its component. */
async function started(settings: Record<string, unknown>, library: Record<string, unknown> = {}) {
  const fake = fakeLoader({ settings: { enabled: true, shelves: [SHELF], ...settings }, library });
  const client = fakeClient({
    apps: [installed(20, "Brass Lantern"), installed(10, "Aurora Drift")],
    texts: TEXTS,
  });
  const scope: Host & Record<string, unknown> = {
    ...client.scope,
    SteamUIStore: home.store,
  };
  bindDom({ createPortal });
  const plugin = startEdition(fake.loader, scope);
  await settle();
  // The core mounts its area once its settings are in; the loader then draws what it was handed.
  const tree = await loaderTree(fake.components);
  await settle();
  await home.frame();
  return { fake, plugin, tree };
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
    await settle();
    expect(home.root()).toBeNull();
    expect(home.page.querySelector(".ds-shelf")).toBeNull();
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
    await settle();
    expect(home.recents.style.display).toBe("");
    expect(home.tabs.style.display).toBe("");
    await tree.leave();
  });
});

describe("the focus on the plugin's Home", () => {
  // The loader's library with a focus target that has a navigation node, as the client's does.
  const withNavigation = () => {
    const navigation = fakeNavigation();
    return { navigation, library: { Focusable: focusTarget(navigation), GamepadButton: BUTTONS } };
  };
  const card = (name: string) =>
    home.page.querySelector<HTMLElement>(`.ds-card[aria-label="${name}"]`) as HTMLElement;
  const wait = (ms: number) =>
    act(async () => void (await new Promise((done) => setTimeout(done, ms))));

  it("starts on the first card of the first shelf when the client's row is hidden", async () => {
    const { navigation, library } = withNavigation();
    const { plugin, tree } = await started({ hideRecents: true }, library);
    await wait(150);
    expect(home.page.activeElement).toBe(card("Aurora Drift"));
    expect(navigation.taken[0]).toBe(card("Aurora Drift"));

    await act(async () => plugin.onDismount());
    await tree.leave();
  });

  it("starts on the client's own row while that row shows", async () => {
    const tile = clientCard(home.page, { width: 134, height: 201, art: 201 });
    tile.querySelector("img")?.setAttribute("src", "/assets/70/library_600x900.jpg");
    tile.tabIndex = 0;
    home.grid.append(tile);
    const { navigation, library } = withNavigation();
    const { plugin, tree } = await started({}, library);
    await wait(150);
    expect(home.page.activeElement).toBe(tile);
    expect(navigation.taken).toEqual([]);

    await act(async () => plugin.onDismount());
    await tree.leave();
  });

  it("opens the core's search over the Home, and B gives the focus back to the card", async () => {
    const { library } = withNavigation();
    const settings = { hideRecents: true, contextSearchEnabled: true };
    const { plugin, tree } = await started(settings, library);
    await wait(150);
    const first = card("Aurora Drift");
    await act(async () => {
      pad(first, "vgp_onbuttondown", { button: BUTTONS.BUMPER_LEFT });
      pad(first, "vgp_onbuttondown", { button: BUTTONS.BUMPER_RIGHT });
    });
    await wait(50);
    const over = home.page.querySelector("#deck-shelves-home-overlay");
    const field = over?.querySelector("input");
    expect(field).toBeTruthy();
    expect(home.page.activeElement).toBe(field);

    await act(async () => void pad(field as Element, "vgp_oncancel"));
    expect(home.page.querySelector("#deck-shelves-home-overlay")).toBeNull();
    await wait(300);
    expect(home.page.activeElement).toBe(first);

    await act(async () => plugin.onDismount());
    await tree.leave();
  });
});

