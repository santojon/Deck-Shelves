// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createSystemInfo } from "@open-gaming-tools/steam";
import { act, createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cacheGroups, shelfIds } from "../../places/caches";
import { earlierImages } from "../../places/earlier-images";
import { descriptionsKey, EARLIER_KEYS, shelfStem } from "../../places/earlier-keys";
import { Parties, SoftwareLines } from "../../places/diagnostics";
import { seenIn } from "../../places/parties";
import type { BackendVersions } from "../../ports/backend";
import { DASH, linesOf, readingsOf } from "../../places/readings";
import { reportOf } from "../../places/report";
import { placeTexts } from "../../places/texts";

/** The client's scripting object, giving this system information. */
const steamOf = (info: unknown) => ({ System: { GetSystemInfo: async () => info } });

const STABLE = { supported: true, beta: null };

function page(markup = ""): Document {
  const made = document.implementation.createHTMLDocument("page");
  made.body.innerHTML = markup;
  return made;
}

const SHEETS = '<style class="css-loader-style"></style><style class="css-loader-style"></style>';

interface Given {
  steam?: unknown;
  plugins?: string[];
  markup?: string;
  themes?: unknown;
  /** The backend's answer about the client's channel. */
  channel?: unknown;
  versions?: BackendVersions;
}

const MATCHED: BackendVersions = { bundle: "1.2.0", backend: "1.2.0" };

function readings(given: Given) {
  const scope = { DeckyPluginLoader: { plugins: (given.plugins ?? []).map((name) => ({ name })) } };
  const pages = [page(given.markup)];
  const call = vi.fn(async (method: string) =>
    method === "get_client_channel" ? (given.channel ?? STABLE) : given.themes,
  );
  const read = readingsOf({
    seen: () => seenIn(scope, pages),
    system: () => createSystemInfo({ global: { SteamClient: given.steam } }).info(),
    call,
    versions: () => given.versions ?? MATCHED,
  });
  return { read, call };
}

describe("the Diagnostics' readings", () => {
  it("give the client's version with its branch, the themes, the plugins and the parties", async () => {
    const { read } = readings({
      steam: steamOf({ sSteamUIVersion: "1764000000" }),
      plugins: ["CSS Loader", "TabMaster"],
      markup: SHEETS,
      themes: { active: ["Round", "Obsidian"], installed: 4 },
    });
    expect(linesOf(await read.read())).toEqual([
      "Steam: 1764000000 (Stable)",
      "Theme: Round, Obsidian",
      "Decky Loader: yes",
      "CSS Loader: yes",
      "TabMaster: yes",
      "UnifiDeck: no",
      "Non-Steam Badges: no",
      "Plugins: CSS Loader, TabMaster",
      "Backend core: 1.2.0",
    ]);
  });

  it("give the beta the client joined, and no channel when the backend cannot tell", async () => {
    const beta = readings({
      steam: steamOf({ sSteamUIVersion: "1796769581" }),
      channel: { supported: true, beta: "steamdeck_publicbeta" },
    });
    expect(linesOf(await beta.read.read())[0]).toBe("Steam: 1796769581 (Beta: steamdeck_publicbeta)");
    const unknown = readings({
      steam: steamOf({ sSteamUIVersion: "1796769581" }),
      channel: { supported: false },
    });
    expect(linesOf(await unknown.read.read())[0]).toBe("Steam: 1796769581");
  });

  it("say why the backend's calls are held when its core is not the bundle's", async () => {
    const other = readings({ versions: { bundle: "1.2.0", backend: "1.1.0" } });
    expect(linesOf(await other.read.read())).toContain(
      "Backend core: 1.1.0, but this build needs 1.2.0: reinstall the plugin",
    );
    const unnamed = readings({ versions: { bundle: "1.2.0", backend: null } });
    expect(linesOf(await unnamed.read.read())).toContain(
      `Backend core: ${DASH}, but this build needs 1.2.0: reinstall the plugin`,
    );
  });

  it("say a dash for the backend's core until the backend has said it", async () => {
    const { read } = readings({ versions: { bundle: "1.2.0" } });
    expect(linesOf(await read.read())).toContain(`Backend core: ${DASH}`);
  });

  it("read the version's other names", async () => {
    const { read } = readings({ steam: steamOf({ nSteamVersion: 1700000000 }) });
    expect(linesOf(await read.read())[0]).toBe("Steam: 1700000000 (Stable)");
  });

  it("count the theme loader's sheets when the backend names no theme", async () => {
    const { read, call } = readings({ markup: SHEETS, plugins: ["CSS Loader"], themes: undefined });
    expect((await read.read()).theme).toBe("CSS Loader (2)");
    expect(call).toHaveBeenCalledWith("get_css_loader_themes");
  });

  it("ask the backend for no theme while the loader does not list the theme loader", async () => {
    const { read, call } = readings({ markup: SHEETS });
    expect((await read.read()).theme).toBe("CSS Loader (2)");
    expect(call).not.toHaveBeenCalledWith("get_css_loader_themes");
  });

  it("say a dash for what the client and the page do not give", async () => {
    const { read } = readings({ steam: {} });
    const seen = await read.read();
    expect(seen.theme).toBe(DASH);
    expect(linesOf(seen)).toContain(`Steam: ${DASH}`);
    expect(linesOf(seen)).toContain(`Plugins: ${DASH}`);
  });

  it("keep the last read for what cannot wait", async () => {
    const { read } = readings({ steam: steamOf({ sClientVersion: "42" }) });
    expect(read.last()).toBeUndefined();
    await read.read();
    expect(read.last()?.version).toBe("42");
  });

  it("survive a client whose calls throw", async () => {
    const steam = {
      System: {
        GetSystemInfo: () => {
          throw new Error("no");
        },
      },
    };
    const { read } = readings({ steam });
    expect((await read.read()).version).toBeUndefined();
  });
});

describe("the Diagnostics' blocks", () => {
  beforeEach(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  // The two parts as the section draws them, after `refreshes` presses of its refresh.
  const both = (read: ReturnType<typeof readings>["read"], refreshes: number) => {
    const p = { readings: read, texts: placeTexts(undefined), refreshes };
    return createElement(
      Fragment,
      null,
      createElement(SoftwareLines, p),
      createElement(Parties, p),
    );
  };

  it("show the readings once the section opens, one read for both parts, and again at each refresh", async () => {
    let version = "1764000000";
    const info = vi.fn(async () => ({ sSteamUIVersion: version }));
    const { read } = readings({
      steam: { System: { GetSystemInfo: info } },
      plugins: ["TabMaster"],
    });
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => root.render(both(read, 0)));
    await act(async () => root.render(both(read, 0)));
    expect(info).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("1764000000 (Stable)");
    expect(container.textContent).toContain("Co-loaded plugins");
    expect(container.textContent).toContain("Backend core1.2.0");
    const marked = Array.from(container.querySelectorAll('[aria-pressed="true"]'));
    const names = marked.map((tile) => tile.querySelector(".sh-tile__title")?.textContent);
    expect(names).toEqual(["Decky Loader", "TabMaster"]);

    version = "1765000000";
    await act(async () => root.render(both(read, 1)));
    expect(info).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("1765000000 (Stable)");
    await act(async () => root.unmount());
  });

  it("show why the backend's calls are held, in the client's language", async () => {
    const { read } = readings({ versions: { bundle: "1.2.0", backend: "1.1.0" } });
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () =>
      root.render(
        createElement(SoftwareLines, {
          readings: read,
          texts: placeTexts(undefined),
          refreshes: 0,
        }),
      ),
    );
    expect(container.textContent).toContain(
      "1.1.0, but this build needs 1.2.0: reinstall the plugin",
    );
    await act(async () => root.unmount());
  });

  it("lay the parties on one line of six slots, the last one empty", async () => {
    const { read } = readings({});
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () =>
      root.render(
        createElement(Parties, { readings: read, texts: placeTexts(undefined), refreshes: 0 }),
      ),
    );
    const grid = container.querySelector(".sh-tile-grid.ds-diag-parties");
    expect(grid?.querySelectorAll(".sh-tile")).toHaveLength(5);
    expect(container.querySelector("style")?.textContent).toContain(
      ".sh-tile-grid.ds-diag-parties { grid-template-columns: repeat(6, minmax(0, 1fr)); }",
    );
    await act(async () => root.unmount());
  });
});

describe("the problem report's fields", () => {
  const OFF = "off";
  const ON = "on, after starts that did not finish · incomplete, complete, incomplete, incomplete";
  const report = (beta: boolean, client?: string) =>
    reportOf("https://example.test/issues/new", {
      version: () => "3.5.0",
      beta: () => beta,
      client: () => client,
    });

  it("fill the interface mode and the versions the form asks for", () => {
    const fields = report(false, "1764000000").fields?.(
      { name: "SteamOS", version: "3.7.13", machine: "x86_64", isSteamOS: true },
      OFF,
    );
    expect(fields).toEqual({
      steam_mode: "Game Mode (Steam Deck home)",
      safe_mode: "off",
      versions: [
        "Plugin (and stable or beta): 3.5.0 (stable)",
        "OS and version: SteamOS 3.7.13 (x86_64)",
        "Steam client: 1764000000",
        "Decky Loader:",
      ].join("\n"),
    });
  });

  it("say Big Picture off SteamOS, the beta channel, and leave unknown versions to the user", () => {
    const fields = report(true).fields?.({ name: "Windows", version: "11" }, OFF);
    expect(fields?.steam_mode).toBe("Big Picture Mode");
    expect(fields?.versions.split("\n")).toEqual([
      "Plugin (and stable or beta): 3.5.0 (beta)",
      "OS and version: Windows 11",
      "Steam client:",
      "Decky Loader:",
    ]);
  });

  it("put the Diagnostics' Safe Mode value in the form's Safe Mode field", () => {
    expect(report(false).fields?.(undefined, ON)?.safe_mode).toBe(ON);
    expect(report(false).fields?.(undefined, OFF)?.safe_mode).toBe(OFF);
  });

  it("fill only the fields and the options the bug form offers", () => {
    const form = readFileSync(".github/ISSUE_TEMPLATE/bug_report.yml", "utf8");
    const blockOf = (id: string) => form.split(/\n\s+- type: /).find((part) => part.includes(`id: ${id}\n`)) ?? "";
    const options = (id: string) => [...blockOf(id).matchAll(/^\s+- "?([^"\n]+)"?$/gm)].map((m) => m[1]);
    const fields = report(false).fields?.({ name: "SteamOS" }, ON) ?? {};
    for (const id of Object.keys(fields)) expect(blockOf(id)).not.toBe("");
    expect(blockOf("safe_mode").startsWith("input")).toBe(true);
    for (const system of [{ name: "SteamOS" }, { name: "Windows" }])
      expect(options("steam_mode")).toContain(report(false).fields?.(system, OFF)?.steam_mode);
  });

  it("know SteamOS by its name when the system does not say", () => {
    expect(report(false).fields?.({ name: "SteamOS Holo" }, OFF)?.steam_mode).toBe(
      "Game Mode (Steam Deck home)",
    );
    expect(report(false).fields?.(undefined, OFF)?.versions).toContain("OS and version:\n");
  });
});

describe("the edition's cache groups", () => {
  afterEach(() => localStorage.clear());

  it("measure and clear what the earlier release kept under their keys, and nothing else", async () => {
    localStorage.setItem("ds_class_map", "abcd");
    localStorage.setItem("ds_qam_panel_classes", "ef");
    localStorage.setItem("ds-update-check-v1", "xyz");
    localStorage.setItem("deckshelves:kept", "1");
    const groups = cacheGroups(localStorage);
    expect(Object.keys(groups).sort()).toEqual([
      "adaptive_timeout",
      "earlier",
      "tabs",
      "theme_discovery",
      "update",
    ]);
    expect(await groups.theme_discovery?.size()).toBe(6);
    expect(await groups.tabs?.size()).toBe(0);
    await groups.theme_discovery?.clear();
    expect(await groups.theme_discovery?.size()).toBe(0);
    expect(localStorage.getItem("ds-update-check-v1")).toBe("xyz");
    expect(localStorage.getItem("deckshelves:kept")).toBe("1");
  });

  it("count the update checks' kept answers with what the earlier release kept for them", async () => {
    localStorage.setItem("deckshelves:update-check-v1", "ab");
    localStorage.setItem("deckshelves:update-check-beta-v1", "cd");
    localStorage.setItem("ds-update-check-v1", "e");
    localStorage.setItem("ds-update-check-v1-beta", "f");
    localStorage.setItem("deckshelves:kept", "1");
    const { update } = cacheGroups(localStorage);
    expect(await update?.size()).toBe(6);
    await update?.clear();
    expect(await update?.size()).toBe(0);
    expect(localStorage.getItem("deckshelves:kept")).toBe("1");
  });

  it("clear the earlier release's other records by name and by a shelf's stem, and keep every other record", async () => {
    const kept = [
      "ds-boot-outcomes-v2",
      "ds-shelf-cache-gone-1",
      "ds-history-v1",
      "ds-tabs-cache-v1",
      "ds-other-plugin",
      "deck-shelves-other",
      "ds_client_mark",
      "deckshelves:boot-outcomes-v1",
    ];
    const listed = ["ds-boot-outcomes-v1", "ds-store-cache-v1", "ds_app_descriptions_v1_pt-br", "ds-shelf-cache-a1-recent"];
    for (const key of [...kept, ...listed]) localStorage.setItem(key, "ab");
    const { earlier } = cacheGroups(localStorage, { shelves: () => ["a1"], language: "pt-BR", scope: {} });
    expect(await earlier?.size()).toBe(8);
    await earlier?.clear();
    expect(await earlier?.size()).toBe(0);
    expect(listed.filter((key) => localStorage.getItem(key) !== null)).toEqual([]);
    expect(kept.filter((key) => localStorage.getItem(key) === "ab")).toEqual(kept);
  });

  it("measure the earlier release's box of art by its answers' sizes, and let it go with the rest", async () => {
    const boxes = new Map<string, Response[]>([
      ["ds-images-v1", [1200, 800].map((n) => new Response("", { headers: { "content-length": String(n) } }))],
    ]);
    const scope = {
      caches: {
        has: async (name: string) => boxes.has(name),
        open: async (name: string) => ({ matchAll: async () => boxes.get(name) ?? [] }),
        delete: async (name: string) => boxes.delete(name),
      },
    };
    const { earlier } = cacheGroups(localStorage, { scope });
    expect(await earlier?.size()).toBe(2000);
    await earlier?.clear();
    expect(boxes.size).toBe(0);
    expect(await earlier?.size()).toBe(0);
    expect(await earlierImages(scope).clear()).toBe(false);
    expect(await earlierImages({}).size()).toBe(0);
  });

  it("read the shelves' ids from the settings document", () => {
    expect(shelfIds({ shelves: [{ id: "a1" }, { id: 2 }, null, { name: "x" }, { id: "b2" }] })).toEqual(["a1", "b2"]);
    expect(shelfIds({ shelves: "none" })).toEqual([]);
    expect(shelfIds(undefined)).toEqual([]);
  });

  it("name the descriptions' record by the renderer's language, as the earlier release did", () => {
    expect(descriptionsKey("pt-BR")).toBe("ds_app_descriptions_v1_pt-br");
    expect(descriptionsKey("")).toBe("ds_app_descriptions_v1_en");
    expect(descriptionsKey(undefined)).toBe("ds_app_descriptions_v1_en");
  });

  it("list the earlier release's records once each, apart from the other groups, the import and this line's", () => {
    const others = Object.entries(cacheGroups(undefined)).filter(([id]) => id !== "earlier");
    expect(new Set(EARLIER_KEYS).size).toBe(EARLIER_KEYS.length);
    for (const key of EARLIER_KEYS) {
      expect(key).toMatch(/^(ds[-_]|deck-shelves-)/);
      expect(key.startsWith("deckshelves:")).toBe(false);
    }
    expect(others.length).toBe(4);
    const imported = ["ds-pinned-games-v1", "ds-temp-queue-v1", "ds-custom-tags-v1", "deck-shelves-account-v1", "ds-history-v1"];
    const grouped = ["ds-update-check-v1", "ds-update-check-v1-beta", "ds-tabs-cache-v1", "ds_class_map", "ds_qam_panel_classes", "ds-adaptive-timeout-v1"];
    for (const key of [...imported, ...grouped]) expect(EARLIER_KEYS).not.toContain(key);
    expect(shelfStem("a1")).toBe("ds-shelf-cache-a1-");
  });

  it("are empty without the renderer's storage", async () => {
    const groups = cacheGroups(undefined);
    expect(await groups.update?.size()).toBe(0);
    expect(() => groups.update?.clear()).not.toThrow();
  });
});
