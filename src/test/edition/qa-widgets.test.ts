// @vitest-environment jsdom
import type { CoreStart, Host } from "@deck-shelves/core/integrations";
import { act } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEdition } from "../../edition";
import { nodeOf } from "../../client/focus";
import { qaDocument } from "../../qa/document";
import { TYPES, widgetSets } from "../../qa/widgets";
import { bindDom } from "./client-dom";
import { fakeClient } from "./fake-client";
import { type FakeHome, fakeHome, loaderTree, TEXTS } from "./fake-home";
import { fakeLoader } from "./fake-loader";
import { BUTTONS, fakeNavigation, focusTarget, pad } from "./fake-navigation";
import { stepped, turn, until } from "./until";

// This file is a build on the flag, whose value each test names.
const build = vi.hoisted(() => {
  const flags: Record<string, string> = { WIDGETS: "none" };
  Object.assign(globalThis, { __QA_ON__: true, __QA__: flags });
  return { flags, start: undefined as CoreStart | undefined };
});

vi.mock("@deck-shelves/core/integrations", async (original) => {
  const real = await original<typeof import("@deck-shelves/core/integrations")>();
  return { ...real, startCore: (...args: Parameters<typeof real.startCore>) => (build.start = real.startCore(...args)) };
});

const SETS = ["types", "sizes", "stacks", "squares", "large-text", "decoration", "mixed"];
const MINE = {
  enabled: true,
  cloudSyncEnabled: true,
  shelves: [{ id: "mine", title: "Mine" }],
  widgetRows: [{ id: "my-row", widgets: [{ id: "my-widget", provider: "deck-shelves.clock", size: "1x1" }] }],
  widgetPlaces: { top: [{ id: "my-top", provider: "deck-shelves.clock", size: "1x1" }] },
};

const GAMES = Array.from({ length: 12 }, (_, i) => ({
  appid: 10 + i,
  display_name: `Game ${i}`,
  app_type: 1,
  installed: true,
  minutes_playtime_forever: 20,
  rt_last_time_played: 1_790_000_000 + i,
  per_client_data: [{ clientid: "0", installed: true, display_status: 11 }],
}));

type Widget = { id: string; provider: string; size: string; under?: string; card?: object };
type Features = NonNullable<CoreStart["features"]>;
type Row = { id: string; widgets: Widget[] };

const made = (value: string) => qaDocument(MINE, { WIDGETS: value }) as { shelves: Row[]; widgetRows: Row[] };

describe("the widget sets of a build on the flag", () => {
  it("are on a Home of their own, over the same shelf, with none of the user's widgets", () => {
    for (const value of ["none", ...SETS, SETS.join(",")]) {
      const doc = made(value);
      expect(doc.shelves.map((shelf) => shelf.id)).toEqual(["qa-widgets"]);
      expect(doc).toMatchObject({ enabled: true, smartShelves: [], unifiedListEnabled: true });
      expect(JSON.stringify(doc)).not.toContain("my-");
    }
    expect(made("none")).toMatchObject({ widgetRows: [], shelves: [{ widgets: [] }] });
  });

  it("never name two widgets the same, all of them on", () => {
    const { shelves, widgetRows } = made(SETS.join(","));
    const ids = [...shelves, ...widgetRows].flatMap((row) => row.widgets.map((widget) => widget.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("have a text and a space at every size, and every size itself", () => {
    const sizes = made("sizes").widgetRows[0]?.widgets.map((widget) => widget.size) ?? [];
    expect(new Set(sizes).size).toBe(7);
    const cards = made("decoration").widgetRows[0]?.widgets ?? [];
    const spaces = cards.filter((widget) => Object.keys(widget.card ?? {}).length === 0);
    expect(spaces.map((widget) => widget.size)).toEqual(sizes);
    expect(cards).toHaveLength(14);
  });

  it("stop the start on a name that is none of them", () => {
    expect(() => widgetSets("types,toString")).toThrow('DS_QA_WIDGETS takes none, types, sizes, stacks, squares, large-text, decoration, mixed, not "toString"');
    build.flags.WIDGETS = "type";
    expect(() => startEdition(fakeLoader().loader, {})).toThrow('not "type"');
  });
});

describe("the Home of a build on the flag", () => {
  let home: FakeHome;
  let client: ReturnType<typeof fakeClient>;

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
    vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.clear();
    home = fakeHome();
  });

  afterEach(() => {
    home.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  async function started(value: string, flag = "WIDGETS", library = {}) {
    for (const name of Object.keys(build.flags)) delete build.flags[name];
    build.flags[flag] = value;
    const fake = fakeLoader({ settings: MINE, library });
    client = fakeClient({ apps: GAMES, texts: TEXTS });
    const scope: Host & Record<string, unknown> = { ...client.scope, SteamUIStore: home.store };
    bindDom({ createPortal });
    const plugin = startEdition(fake.loader, scope);
    await until(stepped(fake.calls, "the core mounted the Home's area"));
    const tree = await loaderTree(fake.components);
    await until(stepped(fake.calls, "the Home's area was placed", "the Home's area is ready"));
    await home.frame();
    const left = async () => {
      await act(async () => plugin.onDismount());
      await tree.leave();
    };
    const features = build.start?.features;
    if (!features) throw new Error("the core started without its features");
    return { fake, features, left, scope };
  }

  const rows = () =>
    Array.from(home.page.querySelectorAll(".ds-shelf"), (row) => row.getAttribute("data-shelfid"));
  // The cells of the widgets, the ones too far along the row to be drawn yet among them.
  const placed = () =>
    home.page.querySelectorAll('.ds-card[data-ds-card="widget"], .ds-card[data-ds-card="decoration"], .ds-card-slot').length;
  const games = () => home.page.querySelectorAll('.ds-card[data-ds-card="game"]').length;

  it.each([
    ["none", 0, ["qa-widgets"]],
    ["mixed", 4, ["qa-widgets"]],
    ["types", 22, ["qa-widgets-types", "qa-widgets"]],
    ["sizes", 7, ["qa-widgets-sizes", "qa-widgets"]],
    ["stacks", 10, ["qa-widgets-stacks", "qa-widgets"]],
    ["squares", 22, ["qa-widgets-squares", "qa-widgets"]],
    ["large-text", 15, ["qa-widgets-large-text", "qa-widgets"]],
    ["decoration", 14, ["qa-widgets-decoration", "qa-widgets"]],
  ])("draws the rows of %s over the shelf of games", async (value, count, expected) => {
    const { left } = await started(value);
    await until(() => expect(rows()).toEqual(expected));
    await until(() => expect(games()).toBeGreaterThan(5));
    expect(placed()).toBe(count);
    await left();
  });

  it("goes up inside a stack to the widget over the one with the focus", async () => {
    const navigation = fakeNavigation();
    const Focusable = focusTarget(navigation);
    const { left } = await started("stacks", "WIDGETS", { Focusable, GamepadButton: BUTTONS });
    await until(() => expect(rows()).toContain("qa-widgets-stacks"));
    const stack = home.page.querySelector(".ds-widget-cell");
    const [over, under] = stack?.querySelectorAll<HTMLElement>("[data-ds-widget]") ?? [];
    if (!over || !under) throw new Error("the stack does not hold two widgets");
    const field = navigation.node(home.box.appendChild(home.page.createElement("div")));
    const children = [field, nodeOf(under)];
    const around = { m_element: home.box, m_rgChildren: children, GetLayout: () => 1 };
    Object.assign(nodeOf(under) as object, { m_Parent: around });
    const up = await act(async () => pad(under, "vgp_ondirection", { button: BUTTONS.DIR_UP }));
    expect(up.defaultPrevented).toBe(true);
    expect(navigation.taken).toEqual([over]);
    await left();
  });

  it("has the larger letter in its own row alone", async () => {
    const { left } = await started("large-text,types");
    await until(() => expect(rows()).toContain("qa-widgets-large-text"));
    const styles = Array.from(home.page.querySelectorAll("style"), (style) => style.textContent);
    expect(styles.filter((css) => css?.includes("--sh-widget-em: 15px"))).toEqual([
      '[data-shelfid="qa-widgets-large-text"] .sh-widget.sh-widget { --sh-widget-em: 15px; }',
    ]);
    await left();
  });

  it("counts the sources its widgets hold open, none while the screen is taken", async () => {
    const { left, scope } = await started("none");
    const reads = Reflect.get(scope, "__DECK_SHELVES_QA__") as { streams(): unknown };
    const widgets = build.start?.activation?.widgets;
    const provider = "deck-shelves.library";
    const placement = { id: "one", provider, size: "1x1", place: "row" } as const;
    const one = widgets?.open({ placement, shelfId: null, row: 0, index: 0 }, () => {});
    expect(reads.streams()).toEqual({ open: 1, providers: ["deck-shelves.library"] });
    const back = widgets?.hold();
    expect(reads.streams()).toEqual({ open: 0, providers: [] });
    back?.();
    expect(reads.streams()).toMatchObject({ open: 1 });
    one?.end();
    expect(reads.streams()).toMatchObject({ open: 0 });
    await left();
    expect(Reflect.get(scope, "__DECK_SHELVES_QA__")).toEqual({});
  });

  it("draws the test shelf of what was played lately", async () => {
    const { left } = await started("1", "FORCE_ALL_SHELVES_SHOW_RECENTS");
    await until(() => expect(rows()).toContain("qa-recent"));
    await left();
  });

  it("has every widget the core registers in the row of types", async () => {
    const { left } = await started("types");
    const listed = build.start?.activation?.registry.list("widgetProvider") ?? [];
    const names = listed.map(({ id }) => id).filter((id) => id !== "deck-shelves.shelf-numbers");
    expect(names.sort()).toEqual(TYPES.map((name) => `deck-shelves.${name}`).sort());
    await left();
  });

  // What the user can do that ends in a file, in the device's records or in the account's copy.
  async function changed({ store, commands, profiles, backups, files, started: up }: Features) {
    const doc = store.current();
    if (!doc) throw new Error("no settings were shown");
    await act(async () => {
      await up;
      await store.save({ ...doc, hideRecents: true });
      await commands.reorderWidgetRows(["qa-widgets-types"]);
      await profiles.create("Fixture", true);
      await backups.create();
      await backups.safety("import");
      await backups.exportSettings("/tmp/settings.json");
      await files.exportState("/tmp/state.json", []);
    });
  }
  const WRITES = /^(set|create|write|export|data|keep|restore)_(?!status)/;
  const written = (fake: ReturnType<typeof fakeLoader>) =>
    new Set(fake.calls.map((call) => call.method).filter((method) => WRITES.test(method)));

  it("writes its document nowhere, whatever changes it", async () => {
    const { fake, features, left } = await started(SETS.join(","));
    await changed(features);
    for (let i = 0; i < 50; i++) await turn();
    expect(features.store.current()).toMatchObject({ hideRecents: true });
    await left();

    expect([...written(fake)]).toEqual([]);
    expect(JSON.stringify(fake.calls)).not.toContain("qa-");
    expect(fake.written()).toBe(MINE);
    expect([...client.roaming]).toEqual([]);
    expect(localStorage).toHaveLength(0);
  });

  it("would have written it everywhere without the flag", async () => {
    vi.stubGlobal("__QA_ON__", false);
    const { fake, features, left } = await started("none");
    await changed(features);
    await until(() => expect(client.roaming.size).toBeGreaterThan(0));
    expect([...written(fake)]).toEqual(
      expect.arrayContaining(["set_settings", "create_backup", "create_safety_snapshot", "export_settings"]),
    );
    expect(localStorage.length).toBeGreaterThan(0);
    await left();
  });
});
