import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { game, library } from "./bound-library";

const STARTED = Date.parse("2026-03-01T12:00:00Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(STARTED);
});
afterEach(() => vi.useRealTimers());

const own = (file: string) => `/customimages/${file}?c=${STARTED}`;
const store = (file: string, appId = 10) =>
  `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appId}/${file}`;
const mirror = (file: string, appId = 10) =>
  `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/${file}`;
const cached = (file: string) => `https://steamloopback.host/assets/10/${file}?c=7&r=${STARTED}`;

const listed = () =>
  library({
    apps: [game({ local_cache_version: 7, library_capsule_filename: "cap.jpg", icon_hash: "ab12" })],
  });

describe("an app's art", () => {
  it("lists for the portrait the user's own image, the client's copies, then the store's", async () => {
    const art = await listed().port.art?.(10);
    expect(art?.portrait).toEqual([
      own("10p.png"),
      own("10p.jpg"),
      cached("cap.jpg"),
      cached("library_600x900.jpg"),
      store("library_600x900.jpg"),
      mirror("library_600x900.jpg"),
      store("library_600x900_2x.jpg"),
      mirror("library_600x900_2x.jpg"),
      store("capsule_616x353.jpg"),
      mirror("capsule_616x353.jpg"),
      store("header.jpg"),
      mirror("header.jpg"),
      store("capsule_467x181.jpg"),
      store("capsule_231x87.jpg"),
      store("capsule_184x69.jpg"),
      store("capsule_sm_120.jpg"),
    ]);
  });

  it("lists the header, the hero, the logo and the icon in the same order of trust", async () => {
    const art = await listed().port.art?.(10);
    expect(art?.header).toEqual([
      own("10.png"),
      own("10.jpg"),
      cached("library_header.jpg"),
      cached("header.jpg"),
      cached("library_hero.jpg"),
      store("header.jpg"),
      store("library_header.jpg"),
      mirror("header.jpg"),
      store("library_hero.jpg"),
    ]);
    expect(art?.hero).toEqual([
      own("10_hero.png"),
      own("10_hero.jpg"),
      cached("library_hero.jpg"),
      store("library_hero.jpg"),
      mirror("library_hero.jpg"),
    ]);
    expect(art?.logo).toEqual([own("10_logo.png"), cached("logo.png"), store("logo.png")]);
    expect(art?.icon).toEqual([
      own("10_icon.png"),
      own("10_icon.jpg"),
      cached("ab12.jpg"),
      "https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/10/ab12.jpg",
      "https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/10/ab12.png",
      store("icon.jpg"),
    ]);
  });

  it("tries a file under the name the client's details give before the usual one", async () => {
    const { fake, port } = listed();
    fake.details.set(10, {
      details: {
        libraryAssets: {
          strHeaderImage: "f3/header.jpg",
          strHeroImage: "f3/hero.png",
          strLogoImage: "f3/logo.png",
        },
      },
    });
    const art = await port.art?.(10);
    expect(art?.header.slice(2, 6)).toEqual([
      cached("f3/header.jpg"),
      cached("library_header.jpg"),
      cached("header.jpg"),
      cached("f3/hero.png"),
    ]);
    expect(art?.hero[2]).toBe(cached("f3/hero.png"));
    expect(art?.logo.slice(1, 3)).toEqual([cached("f3/logo.png"), cached("logo.png")]);
  });

  it("takes the whole address of the art behind the page as the client gives it", async () => {
    const { fake, port } = listed();
    const behind = "https://steamloopback.host/clientassets/libraryhero/10/e9/library_hero.jpg";
    fake.details.set(10, {
      details: {
        libraryAssets: {
          strHeaderImage: "e9/library_header.jpg",
          strLogoImage: "e9/logo.png",
          strHeroURL: behind,
          strHeroBlurURL: "https://steamloopback.host/clientassets/libraryhero/10/e9/blur.jpg",
        },
      },
    });
    const art = await port.art?.(10);
    expect(art?.hero).toEqual([
      own("10_hero.png"),
      own("10_hero.jpg"),
      behind,
      cached("library_hero.jpg"),
      store("library_hero.jpg"),
      mirror("library_hero.jpg"),
    ]);
    expect(art?.header.slice(2, 6)).toEqual([
      cached("e9/library_header.jpg"),
      cached("library_header.jpg"),
      cached("header.jpg"),
      behind,
    ]);
    expect(art?.logo.slice(1, 3)).toEqual([cached("e9/logo.png"), cached("logo.png")]);
  });

  it("keeps the user's own image ahead of the client's address and of the icon by its hash", async () => {
    const { fake, port } = listed();
    const behind = "https://steamloopback.host/clientassets/libraryhero/10/e9/library_hero.jpg";
    fake.details.set(10, { details: { libraryAssets: { strHeroURL: behind } } });
    const art = await port.art?.(10);
    expect(art?.hero.indexOf(own("10_hero.jpg"))).toBeLessThan(art?.hero.indexOf(behind) ?? -1);
    expect(art?.header.slice(0, 2)).toEqual([own("10.png"), own("10.jpg")]);
    expect(art?.icon.slice(0, 3)).toEqual([own("10_icon.png"), own("10_icon.jpg"), cached("ab12.jpg")]);
  });

  it("gives the user's own and the store's addresses for an app the client keeps no art of", async () => {
    const art = await listed().port.art?.(999);
    const fromClient = (list: readonly string[] = []) =>
      list.filter((address) => address.startsWith("https://steamloopback.host"));
    expect(fromClient(art?.portrait)).toEqual([
      `https://steamloopback.host/assets/999/library_600x900.jpg?r=${STARTED}`,
    ]);
    expect([art?.header, art?.hero, art?.logo, art?.icon].flatMap(fromClient)).toEqual([]);
    expect(art?.logo).toEqual([own("999_logo.png"), store("logo.png", 999)]);
    expect(art?.hero.slice(2)).toEqual([
      store("library_hero.jpg", 999),
      mirror("library_hero.jpg", 999),
    ]);
  });

  it("repeats no address within a kind", async () => {
    const { fake, port } = library({ apps: [game({ local_cache_version: "7" })] });
    fake.details.set(10, { details: { libraryAssets: { strLogoImage: "logo.png" } } });
    const art = await port.art?.(10);
    expect(art?.logo).toEqual([own("10_logo.png"), cached("logo.png"), store("logo.png")]);
    expect(art?.portrait.filter((address) => address === cached("library_600x900.jpg"))).toHaveLength(
      1,
    );
  });

  it("keeps one revision of the user's own images until it is renewed", async () => {
    const { port } = listed();
    const first = await port.art?.(10);
    vi.advanceTimersByTime(3_600_000);
    expect(await port.art?.(10)).toEqual(first);
  });

  it("loads again under a new revision once renewed, and says that no app's own fields changed", async () => {
    const { port, renewArt, stop } = listed();
    const heard: unknown[] = [];
    port.subscribe((change) => heard.push(change));
    const apps = port.apps();
    vi.advanceTimersByTime(90_000);
    renewArt();
    const art = await port.art?.(10);
    expect(art?.portrait[0]).toBe(`/customimages/10p.png?c=${STARTED + 90_000}`);
    expect(art?.portrait[2]).toBe(
      `https://steamloopback.host/assets/10/cap.jpg?c=7&r=${STARTED + 90_000}`,
    );
    expect(heard).toEqual([{ apps: [] }]);
    expect(port.apps()).toBe(apps);
    stop();
    renewArt();
    expect(heard).toHaveLength(1);
  });
});

describe("an app's art, asked again", () => {
  it("is read of the client once until the client tells a change", async () => {
    const { port, fake } = listed();
    const first = await port.art?.(10);
    (fake.apps.get(10) as Record<string, unknown>).local_cache_version = 8;
    expect(await port.art?.(10)).toBe(first);
    fake.send("overviews");
    const again = await port.art?.(10);
    expect(again?.portrait[2]).toBe(`https://steamloopback.host/assets/10/cap.jpg?c=8&r=${STARTED}`);
  });

  it("is read again under a renewed revision", async () => {
    const { port, renewArt } = listed();
    const first = await port.art?.(10);
    vi.advanceTimersByTime(1_000);
    renewArt();
    expect(await port.art?.(10)).not.toBe(first);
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
