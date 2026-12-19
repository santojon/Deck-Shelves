// @vitest-environment jsdom
import { type CoreStart, startCore } from "@deck-shelves/core/integrations";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EDITION_LANGUAGES, editionCatalogOf, placeTexts } from "../../places/texts";
import { bindings } from "../../ports";
import { IMPORT_ID, type TabImportReach, tabImport } from "../../tab-import";
import { fakeClient } from "./fake-client";
import { fakeLoader, quietLog } from "./fake-loader";

type Doc = Record<string, unknown>;
type Descriptor = Record<string, unknown> & {
  runImport?: () => Promise<void>;
  importer?: () => Promise<unknown>;
  import?: (raw: string) => string;
  displayName: string;
};

// An account whose SteamID64's low 32 bits are 42.
const STEAM_ID = "76561197960265770";

const tab = (
  title: string,
  position: number,
  filters: unknown[] = [{ type: "installed", params: {} }],
) => ({
  title,
  position,
  categoriesToInclude: 1,
  filters,
});

const FILE = {
  usersDict: {
    "42": {
      tabProfiles: { work: {} },
      tabs: {
        couch: tab("Couch", 0),
        later: tab("Later", -1),
        none: tab("Empty", 1, [{ type: "whitelist", params: { games: [] } }]),
      },
    },
  },
};

/** The core's public API as a mount sees it, recording what the import registers. */
function fakeApi() {
  const registered: Record<string, Descriptor[]> = { type: [], handler: [] };
  const translations: [string, Record<string, string>][] = [];
  const api = {
    registerImportType: (d: Descriptor) => registered.type?.push(d),
    registerImportHandler: (d: Descriptor) => registered.handler?.push(d),
    registerTranslations: (locale: string, dict: Record<string, string>) =>
      translations.push([locale, dict]),
  };
  return { api, registered, translations };
}

/** A started core with its runtime global, recording what the import registers. */
function fakeCore(doc: Doc) {
  const mounts: { name: string; apiRange: string; release: ReturnType<typeof vi.fn> }[] = [];
  const api = fakeApi();
  const global = {
    register(integration: { name: string; apiRange: string; onMount: (api: unknown) => void }) {
      const release = vi.fn();
      mounts.push({ name: integration.name, apiRange: integration.apiRange, release });
      integration.onMount(api.api);
      return release;
    },
  };
  const features = { store: { current: () => doc } };
  const start = { activation: { runtime: { global } }, features } as unknown as CoreStart;
  return { start, mounts, ...api };
}

function reachOf(given: Partial<TabImportReach> & { answer?: unknown } = {}) {
  const calls: unknown[] = [];
  let shown: ((shown: boolean) => void) | undefined;
  const reach: TabImportReach = {
    version: "3.5.0",
    call: async (method, args) => {
      calls.push([method, args]);
      return given.answer ?? { ok: true, text: JSON.stringify(FILE), name: "settings.json" };
    },
    account: () => STEAM_ID,
    collections: () => [],
    now: () => new Date(2026, 11, 2).getTime(),
    random: Math.random,
    texts: placeTexts(undefined).current,
    listed: () => true,
    subscribeShown: (listener) => {
      shown = listener;
      return () => {
        shown = undefined;
      };
    },
    log: quietLog,
    ...given,
  };
  return { reach, calls, show: (value: boolean) => shown?.(value) };
}

const EXISTING = { id: "old", title: "Couch", source: { type: "tab", tab: "all" } };

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 50))));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("where the import shows", () => {
  it("registers an import type and a handler through the public API while the loader lists the plugin", () => {
    const core = fakeCore({ shelves: [] });
    const stop = tabImport(reachOf().reach).follow(core.start);

    expect(core.mounts.map((m) => [m.name, m.apiRange])).toEqual([
      ["Deck Shelves tab import", ">=5.0.0-0 <6.0.0"],
    ]);
    expect(core.registered.type).toEqual([
      expect.objectContaining({
        id: IMPORT_ID,
        displayName: "Import from TabMaster",
        target: "shelves",
      }),
    ]);
    expect(core.registered.handler).toEqual([
      expect.objectContaining({
        id: IMPORT_ID,
        displayName: "Import from TabMaster",
        fileExtension: "json",
      }),
    ]);
    expect(core.translations).toEqual([["en-US", { integration_tabmaster: "TabMaster" }]]);
    stop();
    expect(core.mounts[0]?.release).toHaveBeenCalledOnce();
  });

  it("registers once the plugin is listed at a showing of the panel, and releases it once it is gone", () => {
    let listed = false;
    const core = fakeCore({ shelves: [] });
    const { reach, show } = reachOf({ listed: () => listed });
    tabImport(reach).follow(core.start);
    expect(core.mounts).toHaveLength(0);

    listed = true;
    show(true);
    show(true);
    expect(core.mounts).toHaveLength(1);

    listed = false;
    show(true);
    expect(core.mounts[0]?.release).toHaveBeenCalledOnce();
  });

  it("names the import in every language the edition ships, for the core to draw it in the user's", async () => {
    const core = fakeCore({ shelves: [] });
    const stop = tabImport(reachOf().reach).follow(core.start);
    await settle();

    // Each language's catalog is its own chunk, so a busy machine may still be loading some.
    await vi.waitFor(() =>
      expect(core.translations.map(([language]) => language).sort()).toEqual(
        [...EDITION_LANGUAGES].sort(),
      ),
    );
    for (const [language, dict] of core.translations) {
      const catalog = await editionCatalogOf(language);
      expect(dict).toEqual({ integration_tabmaster: catalog?.integration_tabmaster });
    }
    expect(core.mounts).toHaveLength(1);
    stop();
  });

  it("gives the live file's text as its importer, for the core to preview through the handler", async () => {
    const core = fakeCore({ shelves: [] });
    const { reach, calls } = reachOf();
    tabImport(reach).follow(core.start);
    const type = core.registered.type?.[0];
    expect(type?.runImport).toBeUndefined();
    expect(await type?.importer?.()).toBe(JSON.stringify(FILE));
    expect(calls).toEqual([["read_tab_settings", undefined]]);
  });

  it("gives no text without a file or with an answer it cannot read", async () => {
    for (const answer of [
      { ok: false, error: "file_not_found", files: [] },
      { ok: false, error: "too_large" },
      {},
    ]) {
      const core = fakeCore({ shelves: [] });
      tabImport(reachOf({ answer }).reach).follow(core.start);
      expect(await core.registered.type?.[0]?.importer?.()).toBeUndefined();
    }
  });
});

describe("the import handler", () => {
  it("turns a file for this account into the snapshot of its shelves, its notes in the user's language", () => {
    const core = fakeCore({ shelves: [EXISTING] });
    tabImport(reachOf().reach).follow(core.start);
    const snapshot = JSON.parse(
      core.registered.handler?.[0]?.import?.(JSON.stringify(FILE)) ?? "{}",
    );

    expect(snapshot.deckShelvesSnapshot).toBe(1);
    expect(snapshot.state.shelves.map((s: Doc) => s.title)).toEqual(["Couch", "Empty", "Later"]);
    expect(snapshot.state.shelves.map((s: Doc) => s.id)).not.toContain("old");
    expect(snapshot.report.file).toEqual(["Tab profiles do not come over"]);
    const empty = snapshot.state.shelves.find((s: Doc) => s.title === "Empty");
    expect(snapshot.report.shelves[empty.id]).toEqual([
      "The tab matches no game, so the shelf starts turned off",
    ]);
  });

  it("refuses a file without this account's entry, and one that is not a settings file", () => {
    const core = fakeCore({ shelves: [] });
    tabImport(reachOf({ account: () => "76561197960265729" }).reach).follow(core.start);
    const handler = core.registered.handler?.[0];
    expect(() => handler?.import?.(JSON.stringify(FILE))).toThrow(
      "the file has no tabs for this account",
    );
    expect(() => handler?.import?.("[]")).toThrow("not a settings file");
  });
});

describe("the import through the started core", () => {
  it("previews the importer's text through the handler and adds the chosen shelves after the ones there", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const scope: Record<string, unknown> = {
      ...fakeClient({ account: STEAM_ID }).scope,
      DeckyPluginLoader: { plugins: [{ name: "TabMaster" }] },
    };
    const fake = fakeLoader({
      settings: { enabled: true, shelves: [EXISTING] },
      methods: {
        read_tab_settings: () => ({ ok: true, text: JSON.stringify(FILE), name: "settings.json" }),
        create_safety_snapshot: () => ({ ok: true, backups: [] }),
      },
    });
    const bound = bindings(fake.loader, quietLog, scope);
    const core = startCore(bound.ports, { host: scope, pluginVersion: "3.5.0", log: quietLog });
    const { reach } = reachOf({
      call: (method, args) => bound.ports.backend?.call(method, args) ?? Promise.resolve(),
    });
    const stop = tabImport(reach).follow(core);
    await settle();

    const global = scope.deckShelves as { api: Record<string, () => Descriptor[]> } | undefined;
    // The core registers its own import beside this one.
    const ours = (list: () => Descriptor[]) => list?.().find((d) => d.id === IMPORT_ID);
    const type = ours(global?.api.getRegisteredImportTypes as () => Descriptor[]);
    const handler = ours(global?.api.getRegisteredImportHandlers as () => Descriptor[]);
    expect([type?.id, handler?.id]).toEqual([IMPORT_ID, IMPORT_ID]);
    const files = core.features?.files;
    const preview = await files?.previewThrough(handler as never, String(await type?.importer?.()));
    expect(preview?.notes).toEqual(["Tab profiles do not come over"]);
    expect(preview?.items.map((item) => [item.title, item.state])).toEqual([
      ["Couch", "shown"],
      ["Empty", "off"],
      ["Later", "hidden"],
    ]);
    expect(preview?.items[0]?.sameTitle).toBe(true);
    expect(preview?.items[1]?.notes).toEqual([
      "The tab matches no game, so the shelf starts turned off",
    ]);

    const chosen =
      preview?.items.filter((item) => item.title !== "Later").map((item) => item.key) ?? [];
    expect(preview && (await files?.importPreview(preview, chosen))).toBe(true);
    await settle();
    const saved = fake.written() as { shelves: Doc[] };
    expect(saved.shelves.map((s) => s.title)).toEqual(["Couch", "Couch", "Empty"]);
    expect(saved.shelves[0]).toMatchObject(EXISTING);
    expect(fake.calls.map((c) => c.method)).toContain("create_safety_snapshot");

    stop();
    await core.teardown();
    bound.stop();
  });
});
