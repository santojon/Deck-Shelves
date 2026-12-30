// @vitest-environment jsdom
import { type CoreStart, startCore } from "@deck-shelves/core/integrations";
import { screens } from "@deck-shelves/core/presentation";
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { version } from "../../../package.json";
import { startEdition } from "../../edition";
import { editionScreens } from "../../places";
import { bindings } from "../../ports";
import { fakeLoader, quietLog } from "./fake-loader";
import { stepped, until } from "./until";

const SETTINGS = { enabled: true, ownQamTabEnabled: true };
const OWN_TAB = "Own Quick Access tab";

type Fake = ReturnType<typeof fakeLoader>;

/** The plugin left the loader: its pages are out of it. */
const left = (fake: Fake) => until(() => expect(fake.routes.size).toBe(0));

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
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

async function drawn(content: ReactElement) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () => root.render(content));
  const shows = (text: string) => until(() => expect(container.textContent).toContain(text));
  return { container, root, shows };
}

describe("the edition's places in the core's screens", () => {
  it("fill every named place and each member the screens take from the edition", () => {
    const { options, stop } = editionScreens({
      scope: {},
      backend: undefined,
      versions: () => ({ bundle: "1.0.0" }),
      locale: undefined,
      storage: undefined,
      version: "3.5.0",
      log: quietLog,
    });
    expect(Object.keys(options.places ?? {}).sort()).toEqual([
      "afterCompatIcons",
      "diagnostics",
      "diagnosticsSoftware",
      "experimental",
      "overviewFeatures",
      "shelfDisplay",
      "shelfMenuDisplay",
      "tourText",
    ]);
    expect(options.report?.address).toBe("https://github.com/santojon/Deck-Shelves/issues/new");
    expect(options.links?.releaseNotes?.("3.5.0")).toBe(
      "https://github.com/santojon/Deck-Shelves/releases/tag/v3.5.0",
    );
    expect(typeof options.catalogs).toBe("function");
    expect(typeof options.diagnosticLines).toBe("function");
    stop();
  });

  it("put the version the core shows in the report's form, the bundle's before the core starts", () => {
    const { options, follow, stop } = editionScreens({
      scope: {},
      backend: undefined,
      versions: () => ({ bundle: "1.0.0" }),
      locale: undefined,
      storage: undefined,
      version: "3.5.0",
      log: quietLog,
    });
    const plugin = () => options.report?.fields?.({ name: "SteamOS" }, "off").versions.split("\n")[0];
    expect(plugin()).toBe("Plugin (and stable or beta): 3.5.0 (stable)");
    follow({ version: { current: () => "3.5.0-test.1" } } as unknown as CoreStart);
    expect(plugin()).toBe("Plugin (and stable or beta): 3.5.0-test.1 (stable)");
    stop();
  });

  it("read the client's version from its global object for the Diagnostics' lines", async () => {
    const scope = {
      SteamClient: { System: { GetSystemInfo: async () => ({ sSteamUIVersion: "1764000000" }) } },
    };
    const { options } = editionScreens({
      scope,
      backend: undefined,
      versions: () => ({ bundle: "1.0.0" }),
      locale: undefined,
      storage: undefined,
      version: "3.5.0",
      log: quietLog,
    });
    const lines = await options.diagnosticLines?.();
    expect(lines?.[0]).toBe("Steam: 1764000000");
  });

  it("show the version the package says once the backend answers, asked once, and the bundle's without it", async () => {
    const stamped = "3.4.2-test.20261210T2300Z";
    const fake = fakeLoader({
      settings: SETTINGS,
      methods: {
        // A backend still coming up at the entry: it says the version once the settings were read.
        plugin_version: () => {
          if (!fake.calls.some((call) => call.method === "get_settings")) throw new Error("not ready");
          return stamped;
        },
      },
    });
    const plugin = startEdition(fake.loader, {});
    const edition = await drawn(plugin.content);
    await edition.shows(`Deck Shelves · Version ${stamped}`);
    expect(fake.calls.filter((call) => call.method === "plugin_version")).toHaveLength(1);
    await act(async () => edition.root.unmount());
    plugin.onDismount();
    await left(fake);

    const quiet = fakeLoader({ settings: SETTINGS });
    const silent = startEdition(quiet.loader, {});
    const bundled = await drawn(silent.content);
    await until(stepped(quiet.calls, "the plugin's entry ran"));
    expect(bundled.container.textContent).toContain(`Deck Shelves · Version ${version}`);
    await act(async () => bundled.root.unmount());
    silent.onDismount();
    await left(quiet);
  });

  it("put the own tab's row in the panel's Experimental section, which the core alone leaves out", async () => {
    // The section shows at the advanced interface level.
    const settings = { ...SETTINGS, advancedModeEnabled: true };
    const fake = fakeLoader({ settings });
    const plugin = startEdition(fake.loader, {});
    const edition = await drawn(plugin.content);
    await edition.shows(OWN_TAB);
    await act(async () => edition.root.unmount());
    plugin.onDismount();
    await left(fake);

    const bound = bindings(fakeLoader({ settings }).loader, quietLog, {});
    const core = startCore(bound.ports, { host: {}, pluginVersion: "3.5.0", screens: screens({}) });
    const alone = await drawn(bound.panel.content);
    await alone.shows("Experimental");
    expect(alone.container.textContent).not.toContain(OWN_TAB);
    await act(async () => alone.root.unmount());
    await core.teardown();
    bound.stop();
  });
});
