// @vitest-environment jsdom
import type { Host } from "@deck-shelves/core/integrations";
import { act, createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { version } from "../../../package.json";
import { startEdition } from "../../edition";
import { fakeLoader } from "./fake-loader";
import { afterPatch, fakeRouter } from "./fake-recents";
import { stepped, turn, until } from "./until";

const INSTANCES = "__DECK_SHELVES_INSTANCES__";
const COPIES = Symbol.for("deck-shelves/copies");

type Entry = { dispose(): void; line?: string; version?: string };
type Scope = Host & { [INSTANCES]?: { decky?: Entry } };

/** The states the copies publish in the core's registry on `scope`. */
const published = (scope: object): unknown[] =>
  ((Reflect.get(scope, COPIES) ?? []) as { state: unknown }[]).map((entry) => entry.state);

const TRIGGERS = "Enable trigger-based switching";
const CLOSED = '.sh-collapsible__header[aria-expanded="false"]';
const INSTALLED = {
  id: "installed",
  title: "Installed",
  enabled: true,
  source: { type: "filter", filter: { condition: { filter: "installed" } } },
};

type Fake = ReturnType<typeof fakeLoader>;

/** The start ran to its last step: the settings read, and the package's version asked. */
const entered = (fake: Fake) => until(stepped(fake.calls, "the plugin's entry ran"));

/** The plugin left `scope`: no copy of it is named there. */
const withdrawn = (scope: object) => until(() => expect(published(scope)).toEqual([]));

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

async function drawn(plugin: ReturnType<typeof startEdition>, fake: Fake) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () =>
    root.render(createElement(Fragment, null, plugin.titleView, plugin.content, plugin.icon)),
  );
  await entered(fake);
  await until(() => expect(container.textContent).toContain("Enable shelves on Home"));
  return { container, root };
}

describe("the plugin's entry", () => {
  it("draws the core's panel, whose switch saves through the backend", async () => {
    const fake = fakeLoader();
    const scope: Scope = {};
    const plugin = startEdition(fake.loader, scope);
    const { container, root } = await drawn(plugin, fake);
    expect(plugin.name).toBe("Deck Shelves");
    expect(container.textContent).toContain("Deck Shelves");
    expect(fake.calls.map((call) => call.method)).toContain("get_settings");

    const enable = Array.from(container.querySelectorAll<HTMLElement>('[role="switch"]')).find(
      (row) => row.textContent === "Enable shelves on Home",
    );
    await act(async () => enable?.click());
    await until(() => expect(fake.written()).toMatchObject({ enabled: true }));

    await act(async () => root.unmount());
    plugin.onDismount();
    await withdrawn(scope);
  });

  it("draws the triggers' switch as its own row, beside the loader's switches", async () => {
    const ToggleField = (props: { label: string }) =>
      createElement("div", { "data-lent-switch": "" }, props.label);
    const settings = { enabled: true, advancedModeEnabled: true, shelves: [INSTALLED] };
    const fake = fakeLoader({ settings, library: { ToggleField } });
    const scope: Scope = {};
    const plugin = startEdition(fake.loader, scope);
    const { container, root } = await drawn(plugin, fake);
    for (const header of container.querySelectorAll<HTMLElement>(CLOSED)) {
      await act(async () => header.click());
    }
    const lent = Array.from(container.querySelectorAll("[data-lent-switch]"), (r) => r.textContent);
    expect(lent).toContain("Enable shelves on Home");
    expect(lent).not.toContain(TRIGGERS);
    const own = Array.from(container.querySelectorAll('[role="switch"] .sh-row__label'));
    expect(own.map((label) => label.textContent)).toContain(TRIGGERS);

    await act(async () => root.unmount());
    plugin.onDismount();
    await withdrawn(scope);
  });

  it("registers the core's pages with the loader and removes them at dismount", async () => {
    const fake = fakeLoader();
    const plugin = startEdition(fake.loader, {});
    await until(() =>
      expect([...fake.routes.keys()].sort()).toEqual([
        "/deck-shelves/about",
        "/deck-shelves/rewind",
        "/deck-shelves/settings",
      ]),
    );
    plugin.onDismount();
    await until(() => expect(fake.routes.size).toBe(0));
  });

  it("draws nothing once dismounted, and a second dismount does nothing", async () => {
    const fake = fakeLoader();
    const plugin = startEdition(fake.loader, {});
    const { container, root } = await drawn(plugin, fake);
    await act(async () => plugin.onDismount());
    await until(() => expect(container.querySelector('[role="switch"]')).toBeNull());
    const calls = fake.calls.length;
    await act(async () => plugin.onDismount());
    // Nothing shows a dismount that does nothing: what it might have left waiting gets its turn.
    await turn();
    expect(fake.calls.length).toBe(calls);
    await act(async () => root.unmount());
  });

  it("disposes the copy loaded before it, of either line, and keeps its own dispose in its place", async () => {
    const earlier = vi.fn();
    const scope: Scope = { [INSTANCES]: { decky: { dispose: earlier } } };
    const first = startEdition(fakeLoader().loader, scope);
    expect(earlier).toHaveBeenCalledTimes(1);

    const second = fakeLoader();
    const firstDispose = scope[INSTANCES]?.decky?.dispose;
    startEdition(second.loader, scope);
    await entered(second);
    expect(scope[INSTANCES]?.decky?.dispose).not.toBe(firstDispose);
    // The first copy is gone: its dismount, arriving late from the loader, changes nothing.
    first.onDismount();
    await turn();
    expect(second.routes.size).toBe(3);
    scope[INSTANCES]?.decky?.dispose();
    await until(() => expect(second.routes.size).toBe(0));
  });

  it("keeps its own dispose marked as this line's, with its version", async () => {
    const scope: Scope = {};
    const plugin = startEdition(fakeLoader().loader, scope);
    expect(scope[INSTANCES]?.decky).toMatchObject({ line: "core", version });
    plugin.onDismount();
    await withdrawn(scope);
  });

  it("keeps the version the package says in its own record, as the core's registry does", async () => {
    const stamped = `${version}-test.20261211T2251Z`;
    const scope: Scope = {};
    const plugin = startEdition(fakeLoader({ methods: { plugin_version: () => stamped } }).loader, scope);
    await until(() => expect(scope[INSTANCES]?.decky?.version).toBe(stamped));
    expect(published(scope)).toEqual([expect.objectContaining({ version: stamped })]);
    plugin.onDismount();
    await withdrawn(scope);
  });

  it("is named to the other copies, and acts once the copy of this line before it has withdrawn", async () => {
    const scope: Scope = {};
    const first = fakeLoader();
    startEdition(first.loader, scope);
    await entered(first);
    const second = startEdition(fakeLoader().loader, scope);
    await until(() =>
      expect(published(scope)).toEqual([
        expect.objectContaining({ edition: "standalone", version, acts: true, state: "active" }),
      ]),
    );
    second.onDismount();
    await withdrawn(scope);
  });

  it("is disposed by a copy of the 3.4 line loaded after it, which then has the client alone", async () => {
    const fake = fakeLoader();
    const scope: Scope = {};
    startEdition(fake.loader, scope);
    await entered(fake);
    const record = scope[INSTANCES] as Record<string, Entry>;
    record.decky?.dispose();
    record.decky = { dispose: vi.fn() };
    await withdrawn(scope);
    expect(fake.routes.size).toBe(0);
  });

  it("puts the recents row's patch in place as it starts, and takes it off at dismount", async () => {
    const fake = fakeLoader({ library: { afterPatch } });
    const router = fakeRouter();
    const loader = { ...fake.loader, routerHook: { ...(fake.loader.routerHook as object), ...router } };
    const plugin = startEdition(loader, {});
    await until(() => expect([...router.patches.keys()]).toEqual(["/library/home"]));
    plugin.onDismount();
    await until(() => expect(router.patches.size).toBe(0));
  });

  it("starts although the copy loaded before it fails to dispose", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const scope: Scope = {
      [INSTANCES]: {
        decky: {
          dispose() {
            throw new Error("gone");
          },
        },
      },
    };
    const fake = fakeLoader();
    const plugin = startEdition(fake.loader, scope);
    await entered(fake);
    expect(warned).toHaveBeenCalled();
    expect(typeof scope[INSTANCES]?.decky?.dispose).toBe("function");
    plugin.onDismount();
    await withdrawn(scope);
  });
});

describe("the plugin's update check", () => {
  const LATEST = "https://api.github.com/repos/santojon/Deck-Shelves/releases/latest";
  const RELEASES = "https://github.com/santojon/Deck-Shelves/releases";
  const answered = () =>
    vi.fn(async (_address: string, _init: RequestInit) => ({
      ok: true,
      json: async () => ({ tag_name: "v99.0.0", assets: [] }),
    }));

  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
  afterEach(() => vi.useRealTimers());

  it("asks the client's fetch three seconds after the start, and the panel offers the update", async () => {
    const fetch = answered();
    const browse = vi.fn();
    const scope: Scope & Record<string, unknown> = {
      fetch,
      SteamClient: { System: { OpenInSystemBrowser: browse } },
    };
    const plugin = startEdition(fakeLoader().loader, scope);
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(fetch).toHaveBeenCalledWith(LATEST, expect.anything());

    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => root.render(plugin.content));
    await act(async () => vi.advanceTimersByTimeAsync(50));
    expect(container.textContent).toContain("Update available — v99.0.0");
    const download = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "Download",
    );
    await act(async () => download?.click());
    expect(browse).toHaveBeenCalledWith(RELEASES);

    await act(async () => root.unmount());
    plugin.onDismount();
  });

  it("asks nothing once dismounted", async () => {
    const fetch = answered();
    const scope: Scope & Record<string, unknown> = { fetch };
    const plugin = startEdition(fakeLoader().loader, scope);
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    plugin.onDismount();
    await act(async () => vi.advanceTimersByTimeAsync(60 * 60_000));
    expect(fetch).not.toHaveBeenCalled();
  });
});
