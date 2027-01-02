// @vitest-environment jsdom
import type { CoreBindings, Host } from "@deck-shelves/core/integrations";
import type { ScreensOptions } from "@deck-shelves/core/presentation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QA_FLAGS } from "../../../scripts/build/qa-flags.mjs";
import { startEdition } from "../../edition";
import { fakeClient } from "./fake-client";
import { fakeLoader } from "./fake-loader";

// What a build hands the core, whose own start is left out.
const build = vi.hoisted(() => ({
  flags: {} as Record<string, string>,
  ports: undefined as CoreBindings | undefined,
  screens: undefined as ScreensOptions | undefined,
  edited: [] as string[],
}));

vi.hoisted(() => Object.assign(globalThis, { __QA__: build.flags }));

vi.mock("@deck-shelves/core/presentation", async (original) => ({
  ...(await original<object>()),
  screens: (options: ScreensOptions) => {
    build.screens = options;
  },
}));

vi.mock("@deck-shelves/core/integrations", async (original) => ({
  ...(await original<object>()),
  startCore: (ports: CoreBindings) => {
    build.ports = ports;
    throw new Error("handed over");
  },
}));

vi.mock("@open-gaming-tools/steam", async (original) => {
  const edits = ["create", "createDynamic", "rename", "add", "remove", "delete"];
  const edit = (name: string) => async () => {
    build.edited.push(name);
    return { ok: true, result: "done", id: "uc-1" };
  };
  const report = () => ({ store: true, ready: true });
  return {
    ...(await original<object>()),
    createCollectionEditor: () => ({ ...Object.fromEntries(edits.map((name) => [name, edit(name)])), report }),
  };
});

type Collections = NonNullable<CoreBindings["steamCollections"]>;

const CHANGES: readonly (readonly [string, (port: Collections) => Promise<unknown> | undefined])[] = [
  ["create", (port) => port.create("Couch", [10])],
  ["createDynamic", (port) => port.createDynamic?.("Couch", {} as never)],
  ["rename", (port) => port.rename("uc-1", "Sofa")],
  ["add", (port) => port.add("uc-1", [10])],
  ["remove", (port) => port.remove("uc-1", [10])],
  ["delete", (port) => port.delete("uc-1")],
];

// The flags that take one of a few values; any other value does for the rest.
const VALUES: Readonly<Record<string, string>> = { WIDGETS: "none", LIBRARY_ACCESS: "count" };

const DOWNLOADING = {
  appid: 10,
  display_name: "Aurora Drift",
  app_type: 1,
  installed: true,
  per_client_data: [{ clientid: "0", installed: true, display_status: 7 }],
};

/** What the core is handed by a build on `flag`, or on none. */
function handed(flag?: string) {
  for (const name of Object.keys(build.flags)) delete build.flags[name];
  if (flag) build.flags[flag] = VALUES[flag] ?? "1";
  vi.stubGlobal("__QA_ON__", flag !== undefined);
  const removed: string[] = [];
  const caches = { delete: async (name: string) => removed.push(name) > 0 };
  const client = fakeClient({ apps: [DOWNLOADING] });
  const paused: unknown[] = [];
  Object.assign(client.scope.SteamClient, { Downloads: { EnableAllDownloads: (on: unknown) => paused.push(on) } });
  const scope: Host & Record<string, unknown> = { ...client.scope, caches };
  expect(() => startEdition(fakeLoader().loader, scope)).toThrow("handed over");
  const { ports, screens } = build;
  if (!ports?.steamCollections || !ports.library || !screens) throw new Error("the core was not handed its ports");
  return { collections: ports.steamCollections, library: ports.library, screens, removed, paused };
}

describe("what a build on a flag can change outside its settings", () => {
  beforeEach(() => {
    build.edited = [];
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe.each(CHANGES)("%s on a collection", (name, change) => {
    it.each(QA_FLAGS)("never reaches the client's editor on %s", async (flag) => {
      const { collections } = handed(flag);
      await expect(change(collections)).resolves.toEqual({ ok: false, reason: "not-offered" });
      expect(build.edited).toEqual([]);
      expect(collections.report()).toEqual({ store: true, ready: true });
    });

    it("reaches it without a flag", async () => {
      await expect(change(handed().collections)).resolves.toMatchObject({ ok: true });
      expect(build.edited).toEqual([name]);
    });
  });

  it.each(QA_FLAGS)("is no download on %s, whose action is still told", (flag) => {
    const { library, paused } = handed(flag);
    const action = library.quickAction?.(10);
    expect(action?.kind).toBe("pause");
    action?.run();
    expect(paused).toEqual([]);
  });

  it("is a download without a flag", () => {
    const { library, paused } = handed();
    library.quickAction?.(10)?.run();
    expect(paused).toEqual([false]);
  });

  it.each(QA_FLAGS)("is not the earlier release's box of art on %s", async (flag) => {
    const { screens, removed } = handed(flag);
    await screens.caches?.earlier?.clear();
    expect(removed).toEqual([]);
  });

  it("is that box without a flag", async () => {
    const { screens, removed } = handed();
    await screens.caches?.earlier?.clear();
    expect(removed).toEqual(["ds-images-v1"]);
  });
});
