import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { libraryPort } from "../../ports/library";
import { game, library, sources } from "./bound-library";
import { fakeClient } from "./fake-client";
import { quietLog } from "./fake-loader";

// A client that has not built its lists is asked again on a timer.
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const brass = { appid: 11, display_name: "Brass Harbor" };
const shot = (appId: number, at: number) => ({ nAppID: appId, strUrl: `screenshots/${appId}/${at}.jpg` });
const screensaver = (userscreenshots: string) => ({
  screensaver_settings: JSON.stringify({ gameslideshow: { userscreenshots } }),
});

describe("the recent games", () => {
  it("are the ones the client's own recent list shows, newest first", async () => {
    const { port } = library({ apps: [game(), brass], recent: [11, 10, 99] });
    expect(await port.recent?.()).toEqual([11, 10]);
  });

  it("are none while the client has not built its lists", async () => {
    const { port } = library({ apps: [game()], recent: [10], ready: false });
    expect(await port.recent?.()).toEqual([]);
  });
});

describe("the user's screenshots", () => {
  it("come with their app and the address each loads from", async () => {
    const { port } = library({
      screenshots: [
        shot(10, 1),
        { nAppID: 11, strUrl: "https://cdn.example/far.jpg" },
        { strUrl: "screenshots/no-app.jpg" },
        { nAppID: 12 },
      ],
    });
    expect(await port.screenshots?.()).toEqual([
      { appId: 10, address: "https://steamloopback.host/screenshots/10/1.jpg" },
      { appId: 11, address: "https://cdn.example/far.jpg" },
    ]);
  });

  it("are thirty at most, the first the client lists", async () => {
    const screenshots = Array.from({ length: 250 }, (_, at) => shot(10, at));
    const shots = await library({ screenshots }).port.screenshots?.();
    expect(shots).toHaveLength(30);
    expect(shots?.[29]?.address).toBe("https://steamloopback.host/screenshots/10/29.jpg");
  });

  it("are read on, a hundred at a time, while fewer than thirty can be shown", async () => {
    const mature = game({ appid: 13, m_setContentDescriptors: new Set([4]) });
    const screenshots = [...Array.from({ length: 180 }, () => shot(13, 0)), shot(10, 7)];
    const { port } = library({ apps: [mature], screenshots, settings: screensaver("general") });
    expect(await port.screenshots?.()).toEqual([
      { appId: 10, address: "https://steamloopback.host/screenshots/10/7.jpg" },
    ]);
  });

  it("leave out mature games where the client's screensaver shows general ones only", async () => {
    const apps = [
      game({ m_setContentDescriptors: new Set([1, 5]) }),
      game({ appid: 11, m_setContentDescriptors: new Set([3]) }),
      game({ appid: 12, m_setContentDescriptors: new Set([4]) }),
    ];
    const screenshots = [shot(10, 1), shot(11, 1), shot(12, 1), shot(99, 1)];
    const general = library({ apps, screenshots, settings: screensaver("general") });
    expect((await general.port.screenshots?.())?.map((s) => s.appId)).toEqual([10, 99]);
    const all = library({ apps, screenshots, settings: screensaver("all") });
    expect(await all.port.screenshots?.()).toHaveLength(4);
  });

  it("are none where the client's screensaver shows no screenshots", async () => {
    const { port } = library({ screenshots: [shot(10, 1)], settings: screensaver("none") });
    expect(await port.screenshots?.()).toEqual([]);
  });

  it("of a list of games are allowed for all, for the ones not marked mature, or for none", () => {
    const apps = [game(), game({ appid: 11, m_setContentDescriptors: new Set([3]) })];
    const allowed = (settings: Record<string, unknown>) =>
      library({ apps, settings }).port.screenshotsAllowed?.([11, 99, 10]);
    expect(allowed(screensaver("all"))).toEqual([11, 99, 10]);
    expect(allowed(screensaver("general"))).toEqual([99, 10]);
    expect(allowed(screensaver("none"))).toEqual([]);
    expect(allowed({})).toEqual([11, 99, 10]);
  });

  it("are not offered on a client without them", () => {
    const fake = fakeClient();
    Reflect.deleteProperty(fake.scope.SteamClient, "Screenshots");
    const { port } = libraryPort(sources(fake).from, quietLog);
    expect(port.screenshots).toBeUndefined();
  });

  it("are all allowed when the client's setting cannot be read", async () => {
    const { port } = library({
      screenshots: [shot(10, 1)],
      settings: { screensaver_settings: "{not json" },
    });
    expect(await port.screenshots?.()).toHaveLength(1);
  });
});
