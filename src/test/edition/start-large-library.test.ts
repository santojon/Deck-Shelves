// @vitest-environment jsdom
import type { Host } from "@deck-shelves/core/integrations";
import { act } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEdition } from "../../edition";
import { bindDom } from "./client-dom";
import { fakeClient, type FakeOverview } from "./fake-client";
import { fakeHome, loaderTree, TEXTS } from "./fake-home";
import { fakeLoader } from "./fake-loader";
import { stepped, until } from "./until";

// More apps than the data the shelves read could once hold at a time.
const APPS = 3_000;

const library = (count: number): FakeOverview[] =>
  Array.from({ length: count }, (_, i) => ({
    appid: (i + 1) * 10,
    display_name: `Game ${i + 1}`,
    app_type: 1,
    installed: i % 4 === 0,
    per_client_data: [{ clientid: "0", installed: i % 4 === 0 }],
    rt_last_time_played: i % 3 === 0 ? 1_700_000_000 + i : 0,
  }));

const SETTINGS = {
  enabled: true,
  hideRecents: true,
  shelves: [
    {
      id: "installed",
      title: "Installed",
      enabled: true,
      source: { type: "filter", filter: { condition: { filter: "installed" } } },
      sort: "alphabetical",
    },
    {
      id: "recent",
      title: "Recent",
      enabled: true,
      source: { type: "filter", filter: { condition: { filter: "playedRecently" } } },
      sort: "recent",
    },
  ],
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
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

// A test build's version, as the package says it and the bundle does not.
const STAMPED = "3.4.2-test.20261204T1351Z";

async function started() {
  const home = fakeHome();
  // A backend still coming up when the entry runs: it says the version once the settings were read.
  const fake = fakeLoader({
    settings: SETTINGS,
    methods: {
      plugin_version: () => {
        if (!fake.calls.some((call) => call.method === "get_settings")) throw new Error("Backend not ready");
        return STAMPED;
      },
    },
  });
  const client = fakeClient({ apps: library(APPS), texts: TEXTS, account: "1" });
  const scope: Host & Record<string, unknown> = {
    ...client.scope,
    SteamUIStore: home.store,
  };
  bindDom({ createPortal });
  const plugin = startEdition(fake.loader, scope);
  await until(stepped(fake.calls, "the core mounted the Home's area"));
  const tree = await loaderTree(fake.components);
  await until(stepped(fake.calls, "the plugin's entry ran", "the Home's area was placed", "the Home's area is ready"));
  await home.frame();
  return { home, fake, plugin, tree };
}

describe("the plugin's start over a large library", () => {
  it("draws the Home's shelves with their cards", async () => {
    const { home, plugin, tree } = await started();
    const cards = () =>
      home.page.querySelectorAll('.ds-shelf[data-shelfid="installed"] .ds-card[data-ds-card="game"]');
    await until(() => expect(cards().length).toBeGreaterThan(0));

    await act(async () => plugin.onDismount());
    await tree.leave();
    home.close();
  });

  it("writes how far the start got in the plugin's log, step by step", async () => {
    const { home, fake, plugin, tree } = await started();
    const texts = fake.calls.filter((call) => call.method === "log_line").map((call) => String(call.args?.text));
    const lines = texts.map((text) => text.replace(/ \{.*$/, ""));
    // The entry's line waits for the package's version, asked once the backend is up; the settings
    // and the library arrive in no fixed order, and the area waits for both.
    expect(lines.slice(0, 2)).toEqual(["start: the bindings were made", "start: the core started"]);
    const entry = texts.find((text) => text.startsWith("start: the plugin's entry ran"));
    expect(entry).toMatch(/^start: the plugin's entry ran \{"ms":\d+,"version":"3\.4\.2-test\.20261204T1351Z"\}$/);
    expect([...lines].sort()).toEqual(
      [
        "start: the plugin's entry ran",
        ...lines.slice(0, 2),
        "start: the settings were read",
        "start: the library listed its apps",
        "start: the core mounted the Home's area",
        "start: the Home's area was placed",
        "start: the Home's area is ready",
      ].sort(),
    );
    expect(lines.indexOf("start: the Home's area was placed")).toBeGreaterThan(
      lines.indexOf("start: the core mounted the Home's area"),
    );
    expect(lines.indexOf("start: the Home's area is ready")).toBeGreaterThan(
      lines.indexOf("start: the library listed its apps"),
    );

    await act(async () => plugin.onDismount());
    await tree.leave();
    home.close();
  });
});
