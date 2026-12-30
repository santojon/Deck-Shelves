// @vitest-environment jsdom
import type { LibraryApp, LibraryPort } from "@deck-shelves/core";
import { type Host, startCore } from "@deck-shelves/core/integrations";
import { screens } from "@deck-shelves/core/presentation";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bindings } from "../../ports";
import { qaPorts, qaStart } from "../../qa";
import { qaDocument } from "../../qa/document";
import { LONG_ROW, longRowCount, longRowLibrary } from "../../qa/long-row";
import { bindDom } from "./client-dom";
import { fakeClient } from "./fake-client";
import { fakeHome, loaderTree, TEXTS } from "./fake-home";
import { fakeLoader, quietLog } from "./fake-loader";
import { until } from "./until";

const game = (appId: number, name: string, more: Partial<LibraryApp> = {}): LibraryApp => ({
  appId,
  name,
  kind: "game",
  installed: true,
  ...more,
});

function libraryOf(listed: () => readonly LibraryApp[], art = vi.fn(async (appId: number) => ({ appId }))) {
  const own = [{ id: "mine", name: "Mine", appIds: [10] }];
  const port = { loaded: true, apps: listed, collections: () => own, art, tabs: () => [] };
  return { port: port as unknown as LibraryPort, art, own };
}

describe("the long row's count", () => {
  it("is the number the flag gives, from ten to five thousand, and fifty for any other value", () => {
    expect(["10", "500", "1500", "5000"].map(longRowCount)).toEqual([10, 500, 1500, 5000]);
    expect(["1", "9", "5001", "yes", "", undefined].map(longRowCount)).toEqual([50, 50, 50, 50, 50, 50]);
  });
});

describe("the library of a build with the long row", () => {
  const OWN = [game(10, "Aurora Drift"), game(20, "Brass Lantern"), game(30, "Hidden", { hidden: true })];

  it("lists the invented games after its own, each a copy of a game on show under another id and name", () => {
    const { port } = libraryOf(() => OWN);
    const apps = longRowLibrary(port, 12).apps();
    expect(apps.slice(0, 3)).toEqual(OWN);
    const invented = apps.slice(3);
    expect(invented).toHaveLength(12);
    expect(invented.map((app) => app.name).slice(0, 2)).toEqual(["Long row game 0001", "Long row game 0002"]);
    expect(new Set(apps.map((app) => app.appId)).size).toBe(15);
    expect(invented.every((app) => app.installed && app.kind === "game" && !app.hidden)).toBe(true);
  });

  it("names them in one more collection, after the user's", () => {
    const { port, own } = libraryOf(() => OWN);
    const library = longRowLibrary(port, 12);
    const lists = library.collections();
    expect(lists.slice(0, 1)).toEqual(own);
    expect(lists[1]).toMatchObject({ id: LONG_ROW, name: "Long row" });
    expect(lists[1]?.appIds).toEqual(library.apps().slice(3).map((app) => app.appId));
  });

  it("gives the same lists back until the library changes", () => {
    let listed = OWN;
    const library = longRowLibrary(libraryOf(() => listed).port, 12);
    const [apps, lists] = [library.apps(), library.collections()];
    expect([library.apps(), library.collections()]).toEqual([apps, lists]);
    expect(library.apps()).toBe(apps);
    expect(library.collections()).toBe(lists);
    listed = [...OWN, game(40, "Cinder")];
    expect(library.apps()).not.toBe(apps);
    expect(library.apps()).toHaveLength(16);
  });

  it("answers for an invented game as the game it copies, and for the others as before", async () => {
    const { port, art } = libraryOf(() => OWN);
    const library = longRowLibrary(port, 12);
    const [first, second, third] = library.apps().slice(3);
    await library.art?.(first?.appId ?? 0);
    await library.art?.(second?.appId ?? 0);
    await library.art?.(third?.appId ?? 0);
    await library.art?.(20);
    expect(art.mock.calls.map(([appId]) => appId)).toEqual([10, 20, 10, 20]);
    expect(library.loaded).toBe(true);
  });

  it("invents no game for a library with none to copy", () => {
    const library = longRowLibrary(libraryOf(() => []).port, 12);
    expect(library.apps()).toEqual([]);
    expect(library.collections()[1]?.appIds).toEqual([]);
  });
});

describe("the settings of a build with the long row", () => {
  it("add its shelf after the user's, at the count asked, with the plugin on", () => {
    const doc = qaDocument({ enabled: false, shelves: [{ id: "mine" }] }, { LONG_ROW: "500" });
    const shelves = doc.shelves as Record<string, unknown>[];
    expect(shelves.map((shelf) => shelf.id)).toEqual(["mine", LONG_ROW]);
    expect(shelves[1]).toMatchObject({
      title: "Long row",
      limit: 500,
      source: { type: "collection", collectionId: LONG_ROW },
    });
    expect(doc.enabled).toBe(true);
  });

  it("show the row alone on a fresh install", () => {
    const doc = qaDocument({ shelves: [{ id: "mine" }] }, { FRESH_INSTALL: "1", LONG_ROW: "50" });
    expect((doc.shelves as { id: string }[]).map((shelf) => shelf.id)).toEqual([LONG_ROW]);
  });
});

describe("the Home of a build with the long row", () => {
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

  it("draws the row with the invented games, and writes nothing", async () => {
    const flags = { FRESH_INSTALL: "1", LONG_ROW: "50" };
    const home = fakeHome();
    const fake = fakeLoader({ settings: { enabled: true, shelves: [] } });
    const apps = [10, 20, 30].map((appid) => ({ appid, display_name: `Game ${appid}`, app_type: 1, installed: true }));
    const client = fakeClient({ apps, texts: TEXTS, account: "1" });
    const scope: Host & Record<string, unknown> = { ...client.scope, SteamUIStore: home.store };
    bindDom({ createPortal });
    const bound = bindings(fake.loader, quietLog, scope);
    const core = startCore(qaPorts(bound.ports, flags), {
      host: scope,
      pluginVersion: "3.5.0",
      log: quietLog,
      screens: screens({}),
      ...qaStart(flags),
    });
    await until(() => expect(fake.components.size).toBeGreaterThan(0));
    const tree = await loaderTree(fake.components);
    const row = () => home.page.querySelector(`.ds-shelf[data-shelfid="${LONG_ROW}"]`);
    const cards = () => Array.from(row()?.querySelectorAll('.ds-card[data-ds-card="game"]') ?? []);
    const names = () => cards().map((card) => card.getAttribute("aria-label"));
    await until(() => expect(names().length).toBeGreaterThan(0));
    expect(names()[0]).toBe("Long row game 0001");
    const boxes = Array.from(row()?.querySelectorAll(".ds-card-box") ?? []);
    expect(boxes).toHaveLength(50);
    expect(boxes.every((box) => box.querySelector(".ds-card, .ds-card-slot"))).toBe(true);
    expect(row()?.querySelector(".ds-card-img")?.getAttribute("src")).toContain("/apps/10/");
    expect(fake.calls.map((call) => call.method)).not.toContain("set_settings");

    await tree.leave();
    await core.teardown();
    bound.stop();
    home.close();
  });
});
