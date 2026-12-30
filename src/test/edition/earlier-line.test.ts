// @vitest-environment jsdom
import { type Host, startCore } from "@deck-shelves/core/integrations";
import { act, createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { version } from "../../../package.json";
import { startEdition } from "../../edition";
import { earlierKeys } from "../../places/earlier-keys";
import { bindings } from "../../ports";
import { fakeClient } from "./fake-client";
import { fakeLoader, quietLog } from "./fake-loader";

// The update from the 3.4 line on the renderer's side: that line's records in the renderer's
// storage and its copy in the account's roaming storage, read through the edition's bindings.

const STEAM_ID = "76561198000000042";
const SALT = "00112233445566778899aabbccddeeff";
const OURS = "deckshelves:";
const EARLIER_COPY = "deck-shelves-settings-sync-v2";
const COPY = "deck-shelves-core-sync-v1";

const shelf = (id: string, title: string) => ({ id, title, source: { type: "tab", tab: "all" } });
const SHELVES = [shelf("couch", "Couch games"), shelf("short", "Short sessions"), shelf("new", "New arrivals")];

/** The key the 3.4 line kept the signed-in account under, as this line derives it. */
async function accountKey(): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SALT + STEAM_ID));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

/** What the 3.4 line left in the renderer's storage, each value as it wrote it. */
const earlierRecords = (key: string): Record<string, unknown> => ({
  "deck-shelves-account-v1": { salt: SALT, last: key, synced: key },
  "ds-history-v1": [620, 400],
  ds_usage_v1: { v: 1, days: { "2026-11-30": { shelfViews: { couch: 2 }, cardLaunches: {}, featureUse: {} } } },
  ds_device_history_v1: { v: 1, signals: { docked: { count: 3, lastSeenMs: 1 } } },
  "ds-notified-suggestions": ["handheld-evening"],
  "ds-pinned-games-v1": [620, 400],
  "ds-temp-queue-v1": [570],
  "ds-custom-tags-v1": { "620": ["couch"] },
  "deck-shelves-settings-cache-v3": { state: { shelves: [shelf("cached-only", "Cached")] } },
  "deck-shelves-last-save-ok": "0",
  "ds-trigger-baseline-v1": { hideRecents: true, note: "baseline-only" },
  "ds-cardsize": { "1280x800": { width: 160, note: "measured-only" } },
});

/** The 3.4 line's copy in the roaming storage: another device's, with one more shelf. */
const earlierCopy = (titles: string[]) =>
  JSON.stringify({
    updatedAt: 1_000,
    settings: { enabled: true, shelves: [...SHELVES, ...titles.map((t) => shelf(t.toLowerCase(), t))] },
  });

function records(prefix: (key: string) => boolean): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i) ?? "";
    if (prefix(key)) out[key] = localStorage.getItem(key);
  }
  return out;
}

const earlier = () => records((key) => !key.startsWith(OURS));
const ours = (name: string): unknown => JSON.parse(localStorage.getItem(OURS + name) ?? "null");
// A real turn of the event loop after a digest of its own: the renderer's digest, which keys the
// account, runs on the runtime's thread pool, slower with the other test files running, and no
// fake timer moves it.
const turn = async () => {
  await crypto.subtle.digest("SHA-256", new Uint8Array(0));
  await new Promise<void>((done) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      done();
    };
    channel.port2.postMessage(null);
  });
};

async function settle(ms = 30_000, step = 500) {
  for (let left = ms; left > 0; left -= step) {
    await act(async () => void (await vi.advanceTimersByTimeAsync(step)));
    await turn();
  }
}

/** A device that ran the 3.4 line: its records, its roaming copy and this line's first record. */
async function updatedDevice() {
  const key = await accountKey();
  for (const [name, value] of Object.entries(earlierRecords(key)))
    localStorage.setItem(name, typeof value === "string" ? value : JSON.stringify(value));
  const client = fakeClient({ account: STEAM_ID, apps: [{ appid: 10, display_name: "Aurora Drift", app_type: 1 }] });
  client.roaming.set(EARLIER_COPY, earlierCopy(["Travel"]));
  const roaming = client.scope.SteamClient.RoamingStorage;
  const loader = fakeLoader({
    settings: {
      enabled: true,
      shelves: SHELVES,
      cloudSyncEnabled: true,
      accountSettings: { owner: key, buckets: {} },
    },
    methods: {
      earlier_import_marker: () => ({ at: 1, source: "record", rev: 3, copied: { document: true } }),
    },
  });
  const scope: Host & Record<string, unknown> = { ...client.scope };
  return {
    key,
    client,
    loader,
    scope,
    reads: vi.spyOn(roaming, "GetString"),
    writes: vi.spyOn(roaming, "SetString"),
    start: () => startEdition(loader.loader, scope),
  };
}

/** The core started over the edition's bindings, as the entry starts it, for its features. */
function startedCore(device: Awaited<ReturnType<typeof updatedDevice>>) {
  const bound = bindings(device.loader.loader, quietLog, device.scope);
  const core = startCore(bound.ports, { host: device.scope, pluginVersion: version, log: quietLog });
  const unfollow = bound.follow(core);
  return {
    features: core.features,
    stop() {
      unfollow();
      void core.teardown();
      bound.stop();
    },
  };
}

const readsOf = (spy: { mock: { calls: unknown[][] } }, name: string) =>
  spy.mock.calls.filter(([key]) => key === name).length;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the 3.4 line's records on the first start", () => {
  it("copies the account, the history and the counts once, and leaves every record of that line as it was", async () => {
    const device = await updatedDevice();
    const before = earlier();
    const plugin = device.start();
    await settle();

    const marker = ours("earlier-import-v1") as { copied: string[] };
    expect([...marker.copied].sort()).toEqual(
      [
        "account-v1",
        "earlier-device-history-v1",
        "gameQueue",
        "gameTags",
        "pinnedGames",
        `play-history-v1:${device.key}`,
        "suggestions-seen-v1",
        "usage-v1",
      ].sort(),
    );
    expect(ours("account-v1")).toMatchObject({ salt: SALT, last: device.key });
    expect(ours(`play-history-v1:${device.key}`)).toEqual([620, 400]);
    expect(ours("suggestions-seen-v1")).toEqual(["handheld-evening"]);
    expect(ours("device-history-v1")).toBeNull();
    expect(earlier()).toEqual(before);
    plugin.onDismount();
  });

  it("neither reads nor writes a record the caches section clears as the 3.4 line's", async () => {
    const device = await updatedDevice();
    localStorage.setItem("ds-shelf-cache-a1-recent", "1");
    const names = earlierKeys(localStorage, ["a1"], navigator.language);
    for (const name of names) if (localStorage.getItem(name) === null) localStorage.setItem(name, "1");
    const read = vi.spyOn(Storage.prototype, "getItem");
    const written = vi.spyOn(Storage.prototype, "setItem");
    const removed = vi.spyOn(Storage.prototype, "removeItem");
    const plugin = device.start();
    await settle();
    const touched = new Set([read, written, removed].flatMap((spy) => spy.mock.calls.map(([key]) => key)));
    expect(touched.has("ds-history-v1")).toBe(true);
    expect(names.filter((name) => touched.has(name))).toEqual([]);
    plugin.onDismount();
  });

  it("carries none of the 3.4 line's caches, settings cache, save result or pre-trigger copy", async () => {
    const device = await updatedDevice();
    const plugin = device.start();
    await settle();
    const kept = JSON.stringify(records((key) => key.startsWith(OURS)));
    for (const only of ["cached-only", "baseline-only", "measured-only"]) expect(kept).not.toContain(only);
    plugin.onDismount();
  });

  it("puts the pinned games, the queue and the tags in the document's lists with the first clock", async () => {
    const device = await updatedDevice();
    const plugin = device.start();
    await settle();
    const saved = device.loader.written() as Record<string, { id: string; updatedAt: number }[]>;
    expect(saved.pinnedGames?.map((entry) => entry.id)).toEqual(["pin:620", "pin:400"]);
    expect(saved.gameQueue?.map((entry) => entry.id)).toEqual(["queue:570"]);
    expect(saved.gameTags).toEqual([expect.objectContaining({ id: "tags:620", tags: ["couch"], updatedAt: 1 })]);
    expect(saved.pinnedGames?.every((entry) => entry.updatedAt === 1)).toBe(true);
    plugin.onDismount();
  });

  it("tells once that the settings came from 3.x", async () => {
    const device = await updatedDevice();
    const plugin = device.start();
    const root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root.render(createElement(Fragment, null, plugin.content)));
    await settle();
    const told = JSON.stringify(device.loader.toasts);
    expect(told.split("Settings imported from Deck Shelves 3.x").length - 1).toBe(1);
    await act(async () => root.unmount());
    plugin.onDismount();
  });

  it("copies nothing again at the next start, whatever the 3.4 line changed meanwhile", async () => {
    const device = await updatedDevice();
    const first = device.start();
    await settle();
    first.onDismount();
    const copied = records((key) => key.startsWith(OURS));
    localStorage.setItem("ds-history-v1", JSON.stringify([999]));
    localStorage.setItem("ds-notified-suggestions", JSON.stringify(["handheld-evening", "weekend"]));

    const plugin = device.start();
    await settle();
    expect(ours(`play-history-v1:${device.key}`)).toEqual([620, 400]);
    expect(ours("suggestions-seen-v1")).toEqual(JSON.parse(copied[`${OURS}suggestions-seen-v1`] ?? "null"));
    expect(ours("earlier-import-v1")).toEqual(JSON.parse(copied[`${OURS}earlier-import-v1`] ?? "null"));
    plugin.onDismount();
  });
});

describe("the 3.4 line's counts and lists after the first start", () => {
  it("keeps the statistics the 3.4 line counted apart until they are joined, and counts after the start", async () => {
    const device = await updatedDevice();
    const started = startedCore(device);
    await settle();
    const usage = started.features?.usage;
    // The counts wait apart until the user joins them to the account.
    expect(await started.features?.history.unassigned.pending()).toBe(true);
    expect(usage?.record().days["2026-11-30"]).toBeUndefined();
    expect(await started.features?.history.unassigned.join()).toBe(true);
    await settle(1_000);
    expect(usage?.record().days["2026-11-30"]?.shelfViews).toEqual({ couch: 2 });

    usage?.featureUsed("search");
    await settle(10_000);
    const days = Object.values(usage?.record().days ?? {});
    expect(usage?.record().days["2026-11-30"]?.shelfViews).toEqual({ couch: 2 });
    expect(days.some((day) => day.featureUse.search === 1)).toBe(true);
    // The copy of the 3.4 line's counts stays as it was.
    expect(ours("usage-v1")).toEqual(JSON.parse(localStorage.getItem("ds_usage_v1") ?? "null"));
    started.stop();
  });

  it("does not tell again a suggestion the 3.4 line already told", async () => {
    const device = await updatedDevice();
    const started = startedCore(device);
    await settle();
    expect(started.features?.suggestionsSeen.isNew("handheld-evening")).toBe(false);
    expect(started.features?.suggestionsSeen.isNew("weekend-binge")).toBe(true);
    started.stop();
  });

  it("does not bring the 3.4 line's lists back after they were emptied here", async () => {
    const device = await updatedDevice();
    const first = device.start();
    await settle();
    first.onDismount();
    const written = device.loader.written() as Record<string, unknown>;
    // Removed here a moment ago: the tombstones are newer than the copied entries' first clock.
    const at = Date.now();
    const tombstones = { "pin:620": at, "pin:400": at, "queue:570": at };
    await device.loader.loader.call("set_settings", {
      settings: { ...written, pinnedGames: [], gameQueue: [], syncTombstones: tombstones },
    });

    const plugin = device.start();
    await settle();
    const saved = device.loader.written() as Record<string, unknown>;
    expect(saved.pinnedGames).toEqual([]);
    expect(saved.gameQueue).toEqual([]);
    plugin.onDismount();
  });
});

describe("the 3.4 line's copy in the roaming storage", () => {
  it("is read once, as the first pass's remote, and never written", async () => {
    const device = await updatedDevice();
    const plugin = device.start();
    await settle();

    const published = JSON.parse(device.client.roaming.get(COPY) ?? "null");
    expect(published.settings.shelves.map((s: { id: string }) => s.id)).toContain("travel");
    const saved = device.loader.written() as { shelves: { id: string }[] };
    expect(saved.shelves.map((s) => s.id)).toEqual(["couch", "short", "new", "travel"]);
    expect(readsOf(device.reads, EARLIER_COPY)).toBe(1);
    expect(readsOf(device.writes, EARLIER_COPY)).toBe(0);
    plugin.onDismount();
  });

  it("is not read again by the later passes, so a device still on 3.4 does not reach this one", async () => {
    const device = await updatedDevice();
    const plugin = device.start();
    await settle();
    device.client.roaming.set(EARLIER_COPY, earlierCopy(["Travel", "Weekend"]));
    await settle(7 * 60_000, 30_000);

    expect(readsOf(device.reads, EARLIER_COPY)).toBe(1);
    expect(readsOf(device.reads, COPY)).toBeGreaterThan(1);
    const saved = device.loader.written() as { shelves: { id: string }[] };
    expect(saved.shelves.map((s) => s.id)).not.toContain("weekend");
    expect(device.client.roaming.get(EARLIER_COPY)).toBe(earlierCopy(["Travel", "Weekend"]));
    plugin.onDismount();
  });
});

describe("this line's copy in the roaming storage", () => {
  it("takes another device's newer copy, and never removes a key unasked", async () => {
    const device = await updatedDevice();
    const removes = vi.spyOn(device.client.scope.SteamClient.RoamingStorage, "DeleteKey");
    const plugin = device.start();
    await settle();
    const published = JSON.parse(device.client.roaming.get(COPY) ?? "null");
    const shelves = [...published.settings.shelves, shelf("weekend", "Weekend")];
    const settings = { ...published.settings, shelves };
    const newer = { ...published, settings, updatedAt: published.updatedAt + 60_000 };
    device.client.roaming.set(COPY, JSON.stringify(newer));
    await settle(4 * 60_000, 30_000);

    const saved = device.loader.written() as { shelves: { id: string }[] };
    expect(saved.shelves.map((s) => s.id)).toContain("weekend");
    expect(removes).not.toHaveBeenCalled();
    plugin.onDismount();
  });
});
