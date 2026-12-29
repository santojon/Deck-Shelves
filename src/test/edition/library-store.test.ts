import type { LibraryApp } from "@deck-shelves/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { libraryPort } from "../../ports/library";
import { game, library, sources } from "./bound-library";
import { fakeClient } from "./fake-client";
import { quietLog } from "./fake-loader";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const only = (overview: Record<string, unknown>) =>
  library({ apps: [game(overview)] }).port.apps()[0] as LibraryApp;

// An overview that keeps no list of its features and answers for one at a time.
const answering = (...ids: number[]) => ({ BHasStoreCategory: (id: number) => ids.includes(id) });

describe("what the store says of an app", () => {
  it("is every feature the overview lists, by the store's id", () => {
    const app = only({ m_setStoreCategories: new Set([2, 9, 28, 29, 62]) });
    expect(app.storeCategoryIds).toEqual(["2", "9", "28", "29", "62"]);
  });

  it.each([
    { features: [2], modes: ["single"] },
    { features: [1], modes: ["multi", "any"] },
    { features: [9], modes: ["coop", "any"] },
    { features: [27], modes: ["online", "any"] },
    { features: [36], modes: ["online", "any"] },
    { features: [38], modes: ["coop", "online", "any"] },
    { features: [48], modes: ["coop", "any"] },
    { features: [49], modes: ["any"] },
    { features: [24], modes: ["local"] },
    { features: [37], modes: ["local", "local_versus"] },
    { features: [39], modes: ["coop", "any", "local", "local_coop"] },
    { features: [22, 23], modes: [] },
  ])("takes the features $features as the play modes $modes", ({ features, modes }) => {
    expect(only({ m_setStoreCategories: new Set(features) }).playModes).toEqual(modes);
  });

  it("says VR only or VR supported by the store's features, and nothing without one", () => {
    const vr = (...ids: number[]) => only({ m_setStoreCategories: new Set(ids) }).vr;
    expect(vr(401, 402)).toBe("only");
    expect(vr(402)).toBe("supported");
    expect(vr(31)).toBe("supported");
    expect(vr(2)).toBeUndefined();
  });

  it("asks an overview that keeps no list for the features a condition can name", () => {
    const app = only(answering(1, 39, 402, 62));
    expect(app.storeCategoryIds).toEqual(["1", "39", "402"]);
    expect(app.playModes).toEqual(["multi", "coop", "any", "local", "local_coop"]);
    expect(app.vr).toBe("supported");
  });

  it("gives an app of no feature an empty list, whichever way the client tells it", () => {
    for (const told of [{ m_setStoreCategories: new Set() }, answering()])
      expect(only(told).storeCategoryIds).toEqual([]);
  });

  it("says nothing of the store for an overview that holds none of it", () => {
    const app = only({});
    expect([app.storeCategoryIds, app.playModes, app.vr, app.storeTags]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("keeps an app whose store reads throw, without its store's features or tags", () => {
    const failing = () => {
      throw new Error("moved");
    };
    const app = only({ BHasStoreCategory: failing, GetStoreTags: failing });
    expect([app.appId, app.storeCategoryIds ?? [], app.storeTags]).toEqual([10, [], undefined]);
  });

  it("lists a store tag by its id and by its name in the client's language", () => {
    const { fake, port } = library({ apps: [game({ GetStoreTags: () => new Set([19, 492]) })] });
    fake.tagNames.set(19, "Action");
    expect(port.apps()[0]?.storeTags).toEqual(["19", "492", "Action"]);
  });

  it("asks the client for a tag's name once, however many apps carry the tag", () => {
    const tagged = (appid: number) => game({ appid, GetStoreTags: () => [19] });
    const { fake, port } = library({ apps: [tagged(10), tagged(11), tagged(12)] });
    const named = vi.fn(() => "Action");
    fake.scope.appStore.GetLocalizationForStoreTag = named;
    const first = port.apps();
    expect(first.map((app) => app.storeTags)).toEqual(Array(3).fill(["19", "Action"]));

    vi.advanceTimersByTime(5_000);
    fake.send("overviews");
    expect(port.apps()).not.toBe(first);
    expect(named).toHaveBeenCalledTimes(1);
  });
});

describe("the names of the store's features", () => {
  it("are the client's own, by the feature's id, without the ones it has no text for", () => {
    const { port } = library({
      texts: {
        "#AppDetails_Feature_SinglePlayer": "Single-player",
        "#AppDetails_Feature_FullController": " Full controller support ",
        "#AppDetails_Feature_CoOp": "#AppDetails_Feature_CoOp",
        "#AppDetails_Feature_HDR": "",
      },
    });
    expect(port.featureNames?.()).toEqual({
      "2": "Single-player",
      "28": "Full controller support",
    });
  });
});

describe("the store's pages", () => {
  it("open in the client's own store view: an app, the user's wishlist, the specials", () => {
    const { fake, port } = library();
    port.openStore?.(10);
    port.openStore?.("wishlist");
    port.openStore?.("specials");
    expect(fake.asked).toEqual([
      "ExecuteSteamURL steam://store/10",
      "ExecuteSteamURL steam://openurl/https://store.example/wishlist/me",
      "ExecuteSteamURL steam://openurl/https://store.steampowered.com/specials/",
    ]);
  });

  it("open at the store's own wishlist address when the client keeps none for the user", () => {
    const { fake, port } = library();
    Reflect.deleteProperty(fake.scope, "urlStore");
    port.openStore?.("wishlist");
    expect(fake.asked).toEqual([
      "ExecuteSteamURL steam://openurl/https://store.steampowered.com/wishlist/",
    ]);
  });

  it("open in the system's browser on a client without a store view", () => {
    const fake = fakeClient();
    Reflect.deleteProperty(fake.scope.SteamClient, "URL");
    const { port } = libraryPort(sources(fake).from, quietLog);
    port.openStore?.(10);
    port.openStore?.("specials");
    expect(fake.asked).toEqual([
      "OpenInSystemBrowser https://store.steampowered.com/app/10/",
      "OpenInSystemBrowser https://store.steampowered.com/specials/",
    ]);
  });

  it("open in the client's own browser where the system's cannot be reached either", () => {
    const fake = fakeClient();
    Reflect.deleteProperty(fake.scope.SteamClient, "URL");
    Reflect.deleteProperty(fake.scope.SteamClient.System, "OpenInSystemBrowser");
    const { port } = libraryPort(sources(fake).from, quietLog);
    port.openStore?.("wishlist");
    expect(fake.asked).toEqual(["OpenURLInClient https://store.example/wishlist/me"]);
  });

  it("have no opener on a client with none of the three", () => {
    const fake = fakeClient();
    Reflect.deleteProperty(fake.scope.SteamClient, "URL");
    Reflect.deleteProperty(fake.scope.SteamClient, "WebChat");
    Reflect.deleteProperty(fake.scope.SteamClient.System, "OpenInSystemBrowser");
    const { port } = libraryPort(sources(fake).from, quietLog);
    expect(port.openStore).toBeUndefined();
  });
});
