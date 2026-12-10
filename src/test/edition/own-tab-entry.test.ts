// @vitest-environment jsdom
import type { Host } from "@deck-shelves/core/integrations";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEdition } from "../../edition";
import { fakeLoader } from "./fake-loader";
import { fakeMenu, type FakeMenu, type Item } from "./fake-menu";

const ROLE = Symbol.for("deck-shelves/own-tab");
const own = (fake: FakeMenu) =>
  fake.lastDraw().filter((item: Item) => Object.getOwnPropertySymbols(item).includes(ROLE));

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("IntersectionObserver", class {
    observe() {}
    disconnect() {}
  });
  // The client is idle at once.
  vi.stubGlobal("requestIdleCallback", (run: () => void) => setTimeout(run, 0));
  vi.stubGlobal("cancelIdleCallback", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
  vi.spyOn(console, "info").mockImplementation(() => {});
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

// The plugin under a loader whose library walks the fake menu's module variables, on a client whose
// controller interface shows that menu.
function started(settings: Record<string, unknown>) {
  const menu = fakeMenu();
  menu.mount();
  const fake = fakeLoader({ library: menu.library, settings });
  const window = { BrowserWindow: { document } };
  const scope: Host & Record<string, unknown> = {
    SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: window } },
  };
  return { menu, plugin: startEdition(fake.loader, scope) };
}

function reopened(menu: FakeMenu) {
  menu.opened(false);
  menu.opened(true);
}

describe("the plugin's own tab", () => {
  it("is in the strip once the settings file turns it on, and gone after dismount", async () => {
    const { menu, plugin } = started({ ownQamTabEnabled: true });
    await settle();
    reopened(menu);
    expect(own(menu)).toHaveLength(1);
    plugin.onDismount();
    await settle();
    reopened(menu);
    expect(own(menu)).toEqual([]);
    menu.unmount();
  });

  it("stays out of the strip while the option is off", async () => {
    const { menu, plugin } = started({ ownQamTabEnabled: false });
    await settle();
    reopened(menu);
    expect(own(menu)).toEqual([]);
    plugin.onDismount();
    await settle();
    menu.unmount();
  });
});
