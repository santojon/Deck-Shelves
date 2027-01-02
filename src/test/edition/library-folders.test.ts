import type { LibraryApp } from "@deck-shelves/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answered, game, library, NO_DISK } from "./bound-library";
import { fakeGuard } from "./fake-guard";

const SHORTCUT = 1073741824;
const MINUTE = 60_000;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const folder = (id: string, more: Record<string, unknown>) => ({
  id,
  named: true,
  sdCard: false,
  category: "external",
  mounted: true,
  ...more,
});

// An internal drive, a card with no name of its own, a card with one, and a network drive.
const FOLDERS = [
  folder("1001", { label: "steam", named: false, category: "internal" }),
  folder("2002", { label: "mmcblk0p1", named: false, sdCard: true }),
  folder("3003", { label: "Vault", sdCard: true, mounted: false }),
  folder("4004", { label: "games", category: "network" }),
];

const disk = (appLibrary: Record<string, string>, tags: Record<string, string[]> = {}) => ({
  get_library_locations: () => ({ supported: true, libraries: FOLDERS, appLibrary }),
  get_shortcut_tags: () => ({ ok: true, tags }),
});

const shortcut = (appid: number) => game({ appid, app_type: SHORTCUT });
const byId = (apps: readonly LibraryApp[]) => new Map(apps.map((app) => [app.appId, app]));

describe("the library folders", () => {
  it("are listed with the backend's names, a card without one by the client's own text", async () => {
    const texts = { "#ContentManagement_ExternalMicroSD": "MicroSD Card" };
    const { port } = library({ texts }, { backend: disk({}) });
    expect(await port.folders?.()).toEqual([
      { id: "1001", name: "steam", kind: "internal", mounted: true },
      { id: "2002", name: "MicroSD Card", kind: "external", mounted: true },
      { id: "3003", name: "Vault", kind: "external", mounted: false },
      { id: "4004", name: "games", kind: "network", mounted: true },
    ]);
  });

  it("keep the backend's name for a card where the client has no text for one", async () => {
    const folders = await library({}, { backend: disk({}) }).port.folders?.();
    expect(folders?.[1]?.name).toBe("mmcblk0p1");
  });

  it("are none where the backend finds no library on the disk", async () => {
    expect(await library({}, { backend: NO_DISK }).port.folders?.()).toEqual([]);
  });

  it("are asked of the backend on every call", async () => {
    const { port, backend } = library({}, { backend: disk({}) });
    await port.folders?.();
    await port.folders?.();
    const asked = backend.calls.filter((method) => method === "get_library_locations");
    // Once when the binding was made, for the apps, and once for each call.
    expect(asked).toHaveLength(3);
  });
});

describe("where an app sits", () => {
  it("is the folder the backend finds it in, and that folder's kind of drive", async () => {
    const apps = [10, 11, 12, 13, 14].map((appid) => game({ appid }));
    const placed = { "10": "1001", "11": "2002", "12": "4004", "13": "gone" };
    const { port } = library({ apps }, { backend: disk(placed) });
    await answered();
    const at = (appId: number) => {
      const app = byId(port.apps()).get(appId);
      return [app?.libraryFolder, app?.storage];
    };
    expect(at(10)).toEqual(["1001", "internal"]);
    // A card is an external drive, as the conditions saved before name it.
    expect(at(11)).toEqual(["2002", "external"]);
    expect(at(12)).toEqual(["4004", "network"]);
    // A folder the backend no longer lists has no kind to name.
    expect(at(13)).toEqual(["gone", undefined]);
    expect(at(14)).toEqual([undefined, undefined]);
  });

  it("comes with the first listing when the backend answers before it is read", async () => {
    const { port } = library({ apps: [game()] }, { backend: disk({ "10": "1001" }) });
    const told = vi.fn();
    port.subscribe(told);
    await answered();
    expect(port.apps()[0]?.libraryFolder).toBe("1001");
    vi.advanceTimersByTime(MINUTE);
    expect(told).not.toHaveBeenCalled();
  });

  it("is told as a change when the backend answers after a listing was read", async () => {
    const { port } = library({ apps: [game()] }, { backend: disk({ "10": "1001" }) });
    const told = vi.fn();
    port.subscribe(told);
    expect(port.apps()[0]?.libraryFolder).toBeUndefined();
    await answered();
    vi.advanceTimersByTime(5_000);
    expect(told).toHaveBeenCalledTimes(1);
    expect(port.apps()[0]?.libraryFolder).toBe("1001");
  });

  it("is told to nobody when the backend answers after the stop", async () => {
    const { port, stop } = library({ apps: [game()] }, { backend: disk({ "10": "1001" }) });
    const told = vi.fn();
    port.subscribe(told);
    port.apps();
    stop();
    await answered();
    vi.advanceTimersByTime(MINUTE);
    expect(told).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("tells no change when the backend has nothing to say", async () => {
    const { port } = library({ apps: [game()] });
    const told = vi.fn();
    port.subscribe(told);
    port.apps();
    await answered();
    vi.advanceTimersByTime(MINUTE);
    expect(told).not.toHaveBeenCalled();
  });

  it("is asked of the backend again on a read five minutes later, and the move is told", async () => {
    const placed = { "10": "1001" };
    const { port, backend } = library({ apps: [game()] }, { backend: disk(placed) });
    const told = vi.fn();
    port.subscribe(told);
    await answered();
    port.apps();

    placed["10"] = "2002";
    vi.advanceTimersByTime(4 * MINUTE);
    expect(port.apps()[0]?.libraryFolder).toBe("1001");
    expect(backend.calls.filter((method) => method === "get_library_locations")).toHaveLength(1);

    vi.advanceTimersByTime(MINUTE);
    port.apps();
    await answered();
    expect(told).toHaveBeenCalledTimes(1);
    expect(port.apps()[0]?.libraryFolder).toBe("2002");
    // Once the collections are no longer compared, no timer is left.
    vi.advanceTimersByTime(10 * MINUTE);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("are asked for again after failed reads, until the library stops", async () => {
    const backend = { ...NO_DISK, get_library_locations: () => Promise.reject(new Error("busy")) };
    const bound = library({ apps: [game()] }, { backend, guard: fakeGuard().guard });
    const asked = () => bound.backend.calls.filter((m) => m === "get_library_locations").length;
    await answered();
    bound.renewFolders();
    await vi.advanceTimersByTimeAsync(4 * MINUTE);
    expect(asked()).toBe(2);
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(asked()).toBe(3);
    bound.stop();
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(asked()).toBe(3);
  });

  it("are asked for again on their own after a failed read, until one is answered", async () => {
    let fails = true;
    const answer = { libraries: [{ id: "a", mounted: true }], appLibrary: { "10": "a" } };
    const get_library_locations = () =>
      fails ? Promise.reject(new Error("busy")) : Promise.resolve(answer);
    const place = { backend: { ...NO_DISK, get_library_locations }, guard: fakeGuard().guard };
    const bound = library({ apps: [game()] }, place);
    const asked = () => bound.backend.calls.filter((m) => m === "get_library_locations").length;
    bound.port.apps();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(asked()).toBe(2);
    fails = false;
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(asked()).toBe(3);
    expect(bound.port.apps()[0]?.libraryFolder).toBe("a");
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(asked()).toBe(3);
    bound.stop();
  });

  it("are asked for again only once the game that runs ends", async () => {
    const power = fakeGuard();
    const backend = { ...NO_DISK, get_library_locations: () => Promise.reject(new Error("busy")) };
    const bound = library({ apps: [game()] }, { backend, guard: power.guard });
    const asked = () => bound.backend.calls.filter((m) => m === "get_library_locations").length;
    await answered();
    power.run(true);
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(asked()).toBe(1);
    power.run(false);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(asked()).toBe(2);
    bound.stop();
  });

  describe("changed while they are asked for", () => {
    /** Each ask of the folders waits for the test to end it. */
    function slow() {
      const asks: { answer(folder: string): void; fail(): void }[] = [];
      const get_library_locations = () =>
        new Promise((resolve, reject) => {
          asks.push({
            answer: (id) =>
              resolve({
                supported: true,
                libraries: [{ id, mounted: true }],
                appLibrary: { "10": id },
              }),
            fail: () => reject(new Error("busy")),
          });
        });
      const power = fakeGuard();
      const place = { backend: { ...NO_DISK, get_library_locations }, guard: power.guard };
      return { ...library({ apps: [game()] }, place), asks, retries: power.polls };
    }

    it("are asked for once more, after the answer", async () => {
      const at = slow();
      at.port.apps();
      at.renewFolders();
      at.renewFolders();
      expect(at.asks).toHaveLength(1);
      at.asks[0]?.answer("before");
      await answered();
      expect(at.asks).toHaveLength(2);
      at.asks[1]?.answer("after");
      await vi.advanceTimersByTimeAsync(5000);
      expect(at.port.apps()[0]?.libraryFolder).toBe("after");
      expect(at.asks).toHaveLength(2);
      at.stop();
    });

    it("leave one retry when every ask fails, and none once the library stops", async () => {
      const at = slow();
      at.renewFolders();
      at.asks[0]?.fail();
      await answered();
      expect([at.asks.length, at.retries.size]).toEqual([2, 0]);
      at.asks[1]?.fail();
      await answered();
      expect(at.retries.size).toBe(1);
      at.renewFolders();
      at.renewFolders();
      at.stop();
      at.asks[2]?.fail();
      await answered();
      at.renewFolders();
      await vi.advanceTimersByTimeAsync(60 * MINUTE);
      expect([at.asks.length, at.retries.size]).toEqual([3, 0]);
    });
  });
});

describe("a shortcut's tags and launcher", () => {
  it("are the tags its tool gave it, which no other app takes", async () => {
    const tags = { "20": ["Nintendo 64", "Racing"], "21": [], "10": ["Not a shortcut"] };
    const apps = [game(), shortcut(20), shortcut(21)];
    const { port } = library({ apps }, { backend: disk({}, tags) });
    await answered();
    const listed = byId(port.apps());
    expect(listed.get(20)?.launcherTags).toEqual(["Nintendo 64", "Racing"]);
    expect(listed.get(21)?.launcherTags).toBeUndefined();
    expect(listed.get(10)?.launcherTags).toBeUndefined();
  });

  it("are read for the signed-in account", async () => {
    const asked: unknown[] = [];
    const backend = {
      ...NO_DISK,
      get_shortcut_tags(args: unknown) {
        asked.push(args);
        return { ok: true, tags: {} };
      },
    };
    library({ account: "76561198000000042" }, { backend });
    library({}, { backend });
    await answered();
    expect(asked).toEqual([{ steamid: "76561198000000042" }, {}]);
  });

  it("stay as they were when a later read of them fails, and are asked again soon", async () => {
    let fails = false;
    const backend = {
      ...NO_DISK,
      get_shortcut_tags: () => (fails ? { ok: false, error: "unreadable" } : { ok: true, tags: { "20": ["Arcade"] } }),
    };
    const bound = library({ apps: [shortcut(20)] }, { backend });
    const tagsAsked = () => bound.backend.calls.filter((m) => m === "get_shortcut_tags").length;
    await answered();
    expect(bound.port.apps()[0]?.launcherTags).toEqual(["Arcade"]);

    fails = true;
    vi.advanceTimersByTime(15 * MINUTE);
    bound.port.apps();
    await answered();
    expect([tagsAsked(), bound.port.apps()[0]?.launcherTags]).toEqual([2, ["Arcade"]]);

    vi.advanceTimersByTime(30_000);
    bound.port.apps();
    expect(tagsAsked()).toBe(3);
    // After two failures in a row the backend is left alone for the usual time.
    await answered();
    vi.advanceTimersByTime(MINUTE);
    bound.port.apps();
    expect(tagsAsked()).toBe(3);
  });

  it("name the launcher by the launcher's own collections, and say when it streams", () => {
    const { port } = library({
      apps: [game(), shortcut(20), shortcut(21), shortcut(22), shortcut(23)],
      collections: [
        { id: "uc-1", displayName: "[Unifideck] Epic", apps: [20, 21, 10] },
        { id: "uc-2", displayName: "[unifideck]  GOG ", apps: [21] },
        { id: "uc-3", displayName: "[Unifideck] Microsoft", apps: [22] },
        { id: "uc-4", displayName: "Epic", apps: [23] },
      ],
    });
    const of = (appId: number) => {
      const app = byId(port.apps()).get(appId);
      return [app?.launcher, app?.streamed];
    };
    expect(of(20)).toEqual(["epic", undefined]);
    // Under two launchers, a shortcut keeps both names.
    expect(of(21)).toEqual(["epic, gog", undefined]);
    expect(of(22)).toEqual(["microsoft", true]);
    expect(of(23)).toEqual([undefined, undefined]);
    // Only a shortcut has a launcher.
    expect(of(10)).toEqual([undefined, undefined]);
  });
});
