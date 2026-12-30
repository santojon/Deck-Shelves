import type { AppArt } from "@deck-shelves/core";
import { APP_ART_ORIGINS } from "@open-gaming-tools/steam";
import { memoryArtPorts } from "@shelveslabs/data/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf } from "../../client/client";
import { storeImages } from "../../ports/library/art";
import { answered, game, library } from "./bound-library";

const STARTED = Date.parse("2026-03-01T12:00:00Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(STARTED);
});
afterEach(() => vi.useRealTimers());

const OWN = "https://steamloopback.host/customimages";
const cached = (file: string, version = 7) =>
  `https://steamloopback.host/assets/10/${file}?c=${version}`;

// The client found the user's own portrait as a PNG, written at this time.
const ownPortrait = { custom_images_found: 1 << 4, rt_custom_image_mtime: 1_700_000_000 };

const twoApps = () => ({
  apps: [
    game({ local_cache_version: 7, library_capsule_filename: "cap.jpg", icon_hash: "ab12" }),
    game({ appid: 20, local_cache_version: 3 }),
  ],
});

// The client's window, showing `path`; `go` moves it and tells whoever listens.
function clientWindow(path: string) {
  const heard = new Set<() => void>();
  const router = {
    location: { pathname: path },
    listen(listener: () => void) {
      heard.add(listener);
      return () => heard.delete(listener);
    },
  };
  const document = { createElement() {}, querySelectorAll() {}, documentElement: {} };
  const scope = {
    SteamUIStore: {
      WindowStore: { GamepadUIMainWindowInstance: { BrowserWindow: { document }, m_history: router } },
    },
  };
  const go = (to: string) => {
    router.location.pathname = to;
    for (const listener of [...heard]) listener();
  };
  return { scope, go, listening: () => heard.size };
}

const allOf = (art: AppArt | undefined) =>
  art ? [art.portrait, art.header, art.hero, art.logo, art.icon].flat() : [];

describe("an app's art", () => {
  it("is where the client's library loads it from", async () => {
    const { port, fake } = library(twoApps());
    const art = await port.art?.(10);
    expect(art).toEqual(clientOf(fake.scope).art.art(10));
    expect(art?.portrait.slice(0, 2)).toEqual([cached("cap.jpg"), cached("library_600x900.jpg")]);
  });

  it("asks for the user's own image only where the client found one, under its time", async () => {
    const { port } = library({ apps: [game({ local_cache_version: 7, ...ownPortrait })] });
    const art = await port.art?.(10);
    expect(art?.portrait[0]).toBe(`${OWN}/10p.png?v=1700000000`);
    expect(allOf(art).filter((address) => address.startsWith(OWN))).toHaveLength(1);
  });

  it("leaves the store out of a shortcut's art", async () => {
    const { port } = library({ apps: [game({ app_type: 1073741824, local_cache_version: 7 })] });
    const art = await port.art?.(10);
    expect(allOf(art).filter((address) => address.includes("steamstatic"))).toEqual([]);
    expect(art?.portrait).toContain(cached("library_600x900.jpg"));
  });

  it("gives the same addresses from one start to the next and on a Home built again", async () => {
    const first = await library(twoApps()).port.art?.(10);
    vi.advanceTimersByTime(3_600_000);
    const { port, renewArt } = library(twoApps());
    renewArt();
    expect(await port.art?.(10)).toEqual(first);
  });
});

describe("an app's art, asked again", () => {
  it("is read of the client once, and again for the app the client tells a change of", async () => {
    const { port, fake } = library(twoApps());
    const heard: unknown[] = [];
    port.subscribe((change) => heard.push(change));
    const [first, other] = [await port.art?.(10), await port.art?.(20)];
    expect(await port.art?.(10)).toBe(first);
    Object.assign(fake.apps.get(10) as Record<string, unknown>, ownPortrait);
    fake.send("overviews");
    vi.advanceTimersByTime(5_000);
    expect(heard).toContainEqual({ apps: [10] });
    expect((await port.art?.(10))?.portrait[0]).toBe(`${OWN}/10p.png?v=1700000000`);
    expect(await port.art?.(20)).toBe(other);
  });

  it("is read again for the app whose page the user leaves, and told as that app's", async () => {
    const page = clientWindow("/library/app/10");
    const { port, stop } = library(twoApps(), { scope: page.scope });
    const heard: unknown[] = [];
    port.subscribe((change) => heard.push(change));
    const [first, other] = [await port.art?.(10), await port.art?.(20)];
    page.go("/library/home");
    expect(heard).toEqual([{ apps: [10] }]);
    expect(await port.art?.(10)).not.toBe(first);
    expect(await port.art?.(20)).toBe(other);
    stop();
    expect(page.listening()).toBe(0);
  });

  it("stays while the user moves between pages that are not an app's", async () => {
    const page = clientWindow("/library/home");
    const { port } = library(twoApps(), { scope: page.scope });
    const first = await port.art?.(10);
    page.go("/library/collection/favorite");
    page.go("/library/home");
    expect(await port.art?.(10)).toBe(first);
  });

  it("asks the client once for the details of an app without them, and tells when they come", async () => {
    const { port, fake } = library({
      apps: [game({ local_cache_version: 7 }), game({ appid: 20, app_type: 1073741824 })],
    });
    const asked: number[] = [];
    Object.assign(fake.scope.appDetailsStore, {
      RequestAppDetails: async (appId: number) => {
        asked.push(appId);
        fake.details.set(appId, { details: { libraryAssets: { strHeroImage: "f3/hero.png" } } });
      },
    });
    const heard: unknown[] = [];
    port.subscribe((change) => heard.push(change));
    expect((await port.art?.(10))?.hero).not.toContain(cached("f3/hero.png"));
    await port.art?.(10);
    await port.art?.(20);
    await answered();
    expect(asked).toEqual([10]);
    expect(heard).toEqual([{ apps: [10] }]);
    expect((await port.art?.(10))?.hero).toContain(cached("f3/hero.png"));
  });

  it("lets a new app ask for its details once an ask brings no answer for a while", async () => {
    const apps = Array.from({ length: 31 }, (_, n) => game({ appid: 10 * (n + 1), local_cache_version: 7 }));
    const { port, fake } = library({ apps });
    const asked: number[] = [];
    Object.assign(fake.scope.appDetailsStore, {
      RequestAppDetails: (appId: number) => {
        asked.push(appId);
        return new Promise(() => {});
      },
    });
    for (const app of apps) await port.art?.(app.appid);
    expect(asked).toHaveLength(30);
    await vi.advanceTimersByTimeAsync(30_000);
    await port.art?.(310);
    expect(asked).toHaveLength(31);
  });
});

describe("an app's descriptions", () => {
  it("are the short and the full one the client holds", async () => {
    const { fake, port } = library();
    fake.descriptions.set(10, { strSnippet: "A drift.", strFullDescription: "<p>Long.</p>" });
    expect(await port.descriptions?.(10)).toEqual({ short: "A drift.", full: "<p>Long.</p>" });
    expect(fake.asked).toEqual([]);
  });

  it("are asked of the client once while it has none, and given when they come", async () => {
    const { fake, port } = library();
    expect(await port.descriptions?.(10)).toEqual({});
    expect(await port.descriptions?.(10)).toEqual({});
    expect(fake.asked).toEqual(["RequestDescriptionsData 10"]);

    fake.descriptions.set(10, { strSnippet: "Here now." });
    expect(await port.descriptions?.(10)).toEqual({ short: "Here now." });
  });

  it("are asked of the client again a minute later, when it still has none", async () => {
    const { fake, port } = library();
    await port.descriptions?.(10);
    vi.advanceTimersByTime(59_000);
    await port.descriptions?.(10);
    expect(fake.asked).toHaveLength(1);
    vi.advanceTimersByTime(1_000);
    await port.descriptions?.(10);
    expect(fake.asked).toEqual(["RequestDescriptionsData 10", "RequestDescriptionsData 10"]);
  });

  it("are none on a client that keeps no descriptions", async () => {
    const { fake, port } = library();
    Reflect.deleteProperty(fake.scope, "appDetailsStore");
    expect(await port.descriptions?.(10)).toEqual({});
    expect(fake.asked).toEqual([]);
  });
});

describe("the device's copies of the store's art", () => {
  it("hold nothing without a place to keep them, and pass addresses through", async () => {
    const images = storeImages(undefined);
    expect(await images.warm(64)).toBe(0);
    expect(images.peek("https://shared.steamstatic.com/store_item_assets/steam/apps/10/header.jpg")).toBeUndefined();
    images.end();
  });

  it("come from the store and then its mirror", () => {
    expect(APP_ART_ORIGINS.store).toEqual([
      "https://shared.steamstatic.com",
      "https://cdn.akamai.steamstatic.com",
    ]);
    expect(APP_ART_ORIGINS.store).not.toContain(APP_ART_ORIGINS.client);
  });

  it("keep the store's images and leave the client's copies where they are", async () => {
    const ports = memoryArtPorts();
    const [store, mirror] = APP_ART_ORIGINS.store.map(
      (origin) => `${origin}/steam/apps/10/header.jpg`,
    );
    const copy = `${APP_ART_ORIGINS.client}/assets/10/cap.jpg?c=7`;
    for (const address of [store, mirror, copy]) ports.serve(address, 64);
    const images = storeImages(ports);

    expect(await images.ask(copy)).toBe(copy);
    expect(await images.ask(store)).not.toBe(store);
    expect(await images.ask(mirror)).not.toBe(mirror);
    expect(ports.downloads).toEqual([store, mirror]);
    images.end();
  });
});
