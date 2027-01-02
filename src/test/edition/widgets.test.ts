import { createAccountStore, createAppStore } from "@open-gaming-tools/steam";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "../../client/client";
import { clientScreensPort } from "../../ports/client-screens";
import { SHORTCUT } from "../../ports/library/app";
import { widgetReadingsPort } from "../../ports/widgets";
import { fakeBackend } from "./fake-client";
import { quietLog } from "./fake-loader";

/** A notice of the client's, and how many hear it. */
function notice<T = void>() {
  const heard = new Set<(told: T) => void>();
  return {
    subscribe: (listener: (told: T) => void) => {
      heard.add(listener);
      return () => heard.delete(listener);
    },
    tell: (told: T) => {
      for (const listener of [...heard]) listener(told);
    },
    heard,
  };
}

const silent = () => () => {};
const readings = (client: object, backend = fakeBackend()) =>
  widgetReadingsPort({ client: client as Client, call: backend.call }, quietLog);

describe("the battery for the widgets", () => {
  const batteryOf = (report: unknown) =>
    readings({ battery: { last: () => report, subscribe: silent } }).battery;

  it.each([
    [
      { hasBattery: true, level: 0.644, state: 1, secondsLeft: 7800 },
      { present: true, level: 64, charging: false, minutesLeft: 130 },
    ],
    [
      { hasBattery: true, level: 0.5, state: 2, secondsLeft: 600 },
      { present: true, level: 50, charging: true },
    ],
    [
      { hasBattery: true, level: 1, state: 3 },
      { present: true, level: 100, charging: true },
    ],
    [{ hasBattery: true, state: 1, secondsLeft: 0 }, { present: true, charging: false }],
    [{ hasBattery: false }, { present: false }],
    [undefined, undefined],
  ])("reads %o", (report, shown) => {
    expect(batteryOf(report)?.current()).toEqual(shown);
  });

  it("tells only what changed on the screen, and stops", () => {
    const { subscribe, tell, heard } = notice();
    let report = { hasBattery: true, level: 0.641, state: 1, secondsLeft: 7800 };
    const battery = readings({ battery: { last: () => report, subscribe } }).battery;
    const changed = vi.fn();
    const stop = battery?.subscribe(changed);
    report = { ...report, level: 0.639, secondsLeft: 7790 };
    tell();
    expect(changed).not.toHaveBeenCalled();
    report = { ...report, level: 0.63 };
    tell();
    expect(changed).toHaveBeenCalledTimes(1);
    stop?.();
    expect(heard.size).toBe(0);
  });
});

describe("the downloads for the widgets", () => {
  const queue = (items: unknown[], progress?: unknown, more = {}) => ({
    items: () => items,
    progress: () => progress,
    subscribe: silent,
    report: () => ({ queue: true }),
    ...more,
  });
  const ITEMS = [
    { appId: 10, completed: true },
    { appId: 20, queueIndex: 2 },
    { appId: 30, queueIndex: 1, active: true },
    { appId: 40, queueIndex: 0 },
    { appId: 50, paused: true },
    { appId: 60, queueIndex: 3 },
  ];
  // The client knows 60 as a tool, and nothing of 40.
  const KNOWN: Record<number, object> = { 20: { type: 1 }, 30: { type: 8 }, 60: { type: 4 } };
  const overview = (appId: number) => KNOWN[appId];
  const apps = { overview, subscribe: silent };

  it("are the games in the queue, the one under way first with its progress", () => {
    const downloads = queue(ITEMS, { appId: 30, percent: 42.4 });
    expect(readings({ apps, downloads }).downloads?.current()).toEqual([
      { appId: 30, active: true, progress: 0.42 },
      { appId: 40, active: false },
      { appId: 20, active: false },
    ]);
  });

  it("are not under way while the user has them paused", () => {
    const downloads = queue(ITEMS, { appId: 30, percent: 42, paused: true });
    expect(readings({ apps, downloads }).downloads?.current()?.[0]).toEqual({
      appId: 30,
      active: false,
      progress: 0.42,
    });
  });

  it("are not known while the client has no queue", () => {
    const downloads = queue([], undefined, { report: () => ({ queue: false }) });
    expect(readings({ apps, downloads }).downloads?.current()).toBeUndefined();
  });

  it("tell their progress by the apps' notice, and nothing of another app's change", () => {
    const [queued, told] = [notice(), notice()];
    let percent = 42;
    const downloads = queue(ITEMS, undefined, {
      progress: () => ({ appId: 30, percent }),
      subscribe: queued.subscribe,
    });
    const changed = vi.fn();
    const stop = readings({ downloads, apps: { ...told, overview } }).downloads?.subscribe(changed);
    told.tell();
    expect(changed).not.toHaveBeenCalled();
    percent = 43;
    told.tell();
    expect(changed).toHaveBeenCalledTimes(1);
    stop?.();
    expect([queued.heard.size, told.heard.size]).toEqual([0, 0]);
  });
});

describe("the friends for the widgets", () => {
  const FRIENDS = [
    { steamId: "a", name: "Ana", nickname: "Aninha", state: "online", playingAppId: 10, inGame: true },
    { steamId: "b", name: "Bea", state: "away", inGame: true },
    { steamId: "c", name: "Caio", state: "offline" },
    { steamId: "d", name: "Davi", state: "invisible" },
    { steamId: "e", name: "Eva", state: "online" },
  ];
  const groups = () => [{ id: 7, name: "Couch", memberIds: ["a", "c"] }, { id: 8, memberIds: [] }];

  it("are those who are on, by the names the user knows them by", () => {
    const friends = { friends: () => FRIENDS, groups, subscribe: silent };
    expect(readings({ friends }).friends?.current()).toEqual({
      friends: [
        { id: "a", name: "Aninha", playing: 10 },
        { id: "b", name: "Bea", playing: "outside" },
        { id: "e", name: "Eva" },
      ],
      groups: [{ id: "7", name: "Couch", friends: ["a", "c"] }],
    });
  });

  it("are not known before the client has their list", () => {
    const friends = { friends: () => undefined, groups, subscribe: silent };
    expect(readings({ friends }).friends?.current()).toBeUndefined();
  });

  it("are no longer told once the client lets their list go", () => {
    const { subscribe, tell } = notice();
    let all: typeof FRIENDS | undefined = FRIENDS;
    const port = readings({ friends: { friends: () => all, groups, subscribe } }).friends;
    const seen: unknown[] = [];
    port?.subscribe(() => seen.push(port.current()));
    all = undefined;
    tell();
    expect(seen).toEqual([undefined]);
  });

  it("are not read by a listener", () => {
    const friends = { friends: vi.fn(), groups: vi.fn(), ...notice() };
    const changed = vi.fn();
    const stop = readings({ friends }).friends?.subscribe(changed);
    friends.tell();
    stop?.();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(friends.friends).not.toHaveBeenCalled();
    expect(friends.groups).not.toHaveBeenCalled();
  });
});

describe("the achievements for the widgets", () => {
  // The client knows 77 as a shortcut, and nothing of the others.
  const overview = (appId: number) => (appId === 77 ? { type: SHORTCUT } : undefined);
  const appsOf = (told: unknown) => {
    const { subscribe: subscribeUnlocks, tell, heard } = notice<number | undefined>();
    const achievementsRead = vi.fn(async (_appId: number) => told);
    const session = { App: { m_CurrentUser: { strSteamID: "76561198000000042" } } };
    const users = notice();
    const RegisterForLoginUsersChanged = (listener: () => void) => ({
      unregister: users.subscribe(listener),
    });
    const account = createAccountStore({
      global: { ...session, SteamClient: { User: { RegisterForLoginUsersChanged } } },
    });
    const apps = { achievementsRead, overview, subscribeUnlocks };
    const port = readings({ apps, account }).achievements;
    return { port, achievementsRead, tell, heard, users, session };
  };
  const of = (achievements: unknown) => appsOf({ state: "read", achievements }).port?.of(10);

  it("have their times in milliseconds, and keep a secret one's name", async () => {
    const list = [
      { id: "a", name: "First", achieved: true, hidden: true, unlockedAt: 5, globalPercent: 40 },
      { id: "b", name: "Secret", achieved: false, hidden: true },
      { id: "c", name: "Ten", achieved: false, progress: { current: 4, min: 1, max: 11 } },
      { id: "d", name: "Flat", achieved: false, progress: { current: 0, min: 0, max: 0 } },
      { name: "No id", achieved: false },
    ];
    await expect(of(list)).resolves.toEqual([
      { id: "a", name: "First", unlocked: true, unlockedAt: 5000, share: 40 },
      { id: "b", unlocked: false },
      { id: "c", name: "Ten", unlocked: false, progress: { now: 3, of: 10 } },
      { id: "d", name: "Flat", unlocked: false },
    ]);
  });

  it("are an empty list for a game the client says has none, and only for it", async () => {
    await expect(appsOf({ state: "none" }).port?.of(10)).resolves.toEqual([]);
    await expect(of([])).resolves.toBeUndefined();
    await expect(of([{ name: "No id", achieved: false }])).resolves.toBeUndefined();
  });

  describe("where the client did not read them", () => {
    const START = Date.parse("2026-10-15T15:00:00Z");
    const UNREAD = { state: "unread" };
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(START);
    });
    afterEach(() => vi.useRealTimers());

    /** Asks for an app's at each of the seconds given, all in vain. */
    async function missedAt(port: ReturnType<typeof appsOf>["port"], appId: number, at: number[]) {
      for (const second of at) {
        vi.setSystemTime(START + second * 1000);
        await expect(port?.of(appId)).rejects.toThrow("achievements");
      }
    }

    it("fail, and are there at the first repeat once the client is ready", async () => {
      const { port, achievementsRead } = appsOf(UNREAD);
      await missedAt(port, 10, [0]);
      achievementsRead.mockResolvedValue({ state: "read", achievements: [{ id: "a", achieved: true }] });
      vi.setSystemTime(START + 5000);
      await expect(port?.of(10)).resolves.toEqual([{ id: "a", unlocked: true }]);
    });

    it("are asked of the client at each of the core's turns, then once a minute", async () => {
      const { port, achievementsRead } = appsOf(UNREAD);
      await missedAt(port, 10, [0, 5, 15, 35, 75]);
      expect(achievementsRead).toHaveBeenCalledTimes(5);
      await missedAt(port, 10, [134]);
      expect(achievementsRead).toHaveBeenCalledTimes(5);
      await missedAt(port, 20, [134]);
      expect(achievementsRead).toHaveBeenCalledTimes(6);
      await missedAt(port, 10, [135, 155]);
      expect(achievementsRead).toHaveBeenCalledTimes(7);
    });

    it("are asked once for two widgets, whose turns are close together", async () => {
      const { port, achievementsRead } = appsOf(UNREAD);
      await missedAt(port, 10, [0, 0, 5, 5.7, 15, 18, 35, 41]);
      expect(achievementsRead).toHaveBeenCalledTimes(4);
      achievementsRead.mockResolvedValue({ state: "none" });
      vi.setSystemTime(START + 75_000);
      await expect(Promise.all([port?.of(10), port?.of(10)])).resolves.toEqual([[], []]);
      expect(achievementsRead).toHaveBeenCalledTimes(5);
    });

    it("are asked for a shortcut once a minute from the start", async () => {
      const { port, achievementsRead } = appsOf(UNREAD);
      await missedAt(port, 77, [0, 5, 15, 35]);
      expect(achievementsRead).toHaveBeenCalledTimes(1);
      await missedAt(port, 77, [60]);
      expect(achievementsRead).toHaveBeenCalledTimes(2);
    });

    it("are asked for at once after the clock went back", async () => {
      const { port, achievementsRead } = appsOf(UNREAD);
      await missedAt(port, 77, [0, -3 * 3600]);
      expect(achievementsRead).toHaveBeenCalledTimes(2);
    });
  });

  it("tell of one unlocked, with the game running then where the client knows it", async () => {
    const { port, achievementsRead, tell } = appsOf({ state: "unread" });
    await expect(port?.of(77)).rejects.toThrow("achievements");
    const changed = vi.fn();
    port?.subscribe?.(changed);
    tell(20);
    tell(undefined);
    expect(changed.mock.calls).toEqual([[20], [undefined]]);
    await expect(port?.of(77)).rejects.toThrow("achievements");
    expect(achievementsRead).toHaveBeenCalledTimes(2);
  });

  describe("of a game never read while others are", () => {
    const READ = { state: "read", achievements: [{ id: "a", achieved: true }] };
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    /** What is told of game 10, asked for twice in vain with another read each time. */
    async function neverRead() {
      const made = appsOf({ state: "unread" });
      const late = { reads: false };
      made.port?.subscribe?.(() => {});
      made.achievementsRead.mockImplementation(async (appId) =>
        appId === 20 || late.reads ? READ : { state: "unread" },
      );
      const askBoth = () => Promise.allSettled([made.port?.of(20), made.port?.of(10)]);
      await askBoth();
      await vi.advanceTimersByTimeAsync(70_000);
      await askBoth();
      const asked = () => made.achievementsRead.mock.calls.filter(([appId]) => appId === 10).length;
      return { ...made, late, asked };
    }

    it("are nothing, and not asked for again until one is unlocked in it", async () => {
      const { port, tell, asked } = await neverRead();
      await expect(port?.of(10)).resolves.toBeUndefined();
      expect(asked()).toBe(2);
      tell(10);
      await expect(port?.of(10)).rejects.toThrow("achievements");
      expect(asked()).toBe(3);
    });

    it("are still nothing, and no empty list, when asked for again in vain", async () => {
      const { port, asked } = await neverRead();
      await vi.advanceTimersByTimeAsync(12 * 60_000);
      await expect(port?.of(10)).resolves.toBeUndefined();
      expect(asked()).toBe(3);
    });

    it("are there once it is read, however late", async () => {
      const { port, late, asked } = await neverRead();
      late.reads = true;
      await vi.advanceTimersByTimeAsync(11 * 60_000);
      await expect(port?.of(10)).resolves.toBeUndefined();
      await vi.advanceTimersByTimeAsync(60_000);
      await expect(port?.of(10)).resolves.toEqual([{ id: "a", unlocked: true }]);
      expect(asked()).toBe(3);
    });
  });

  it("tell of a change in every game once another account signs in, and let go", async () => {
    const { port, achievementsRead, heard, users, session } = appsOf({ state: "unread" });
    await expect(port?.of(77)).rejects.toThrow("achievements");
    const changed = vi.fn();
    const stop = port?.subscribe?.(changed);
    users.tell();
    session.App.m_CurrentUser.strSteamID = "";
    users.tell();
    expect(changed).not.toHaveBeenCalled();
    session.App.m_CurrentUser.strSteamID = "76561198000000043";
    users.tell();
    users.tell();
    expect(changed.mock.calls).toEqual([[]]);
    await expect(port?.of(77)).rejects.toThrow("achievements");
    expect(achievementsRead).toHaveBeenCalledTimes(2);
    stop?.();
    expect([heard.size, users.heard.size]).toEqual([0, 0]);
  });

  it("are heard of from the client once for all, and only while someone listens", () => {
    const unregister = vi.fn();
    const register = vi.fn((_heard: () => void) => ({ unregister }));
    const global = { SteamClient: { GameSessions: { RegisterForAchievementNotification: register } } };
    const port = readings({
      apps: createAppStore({ global }),
      account: createAccountStore({ global }),
    }).achievements;
    expect(register).not.toHaveBeenCalled();
    const changed = vi.fn();
    const stops = [port?.subscribe?.(changed), port?.subscribe?.(changed)];
    expect(register).toHaveBeenCalledTimes(1);
    register.mock.calls[0]?.[0]();
    expect(changed.mock.calls).toEqual([[undefined], [undefined]]);
    stops[0]?.();
    expect(unregister).not.toHaveBeenCalled();
    stops[1]?.();
    expect(unregister).toHaveBeenCalledTimes(1);
  });
});

describe("the screenshots for the widgets", () => {
  const shots = Array.from({ length: 150 }, (_, at) => ({
    appId: 10,
    path: `screenshots/${at}.jpg`,
    takenAt: (at * 7) % 150,
  }));
  const range = async (start: number, end: number) => shots.slice(start, end + 1);
  const report = () => ({ count: true, range: true });

  it("are the last ones taken, wherever the client lists them", async () => {
    const screenshots = { count: async () => shots.length, range, report, subscribe: silent };
    const last = await readings({ screenshots }).screenshots?.latest(2);
    const addresses = [149, 148].map((taken) => shots.find((shot) => shot.takenAt === taken)?.path);
    expect(last).toEqual(
      addresses.map((path) => ({ appId: 10, address: `https://steamloopback.host/${path}` })),
    );
  });

  it("load the client's smaller copy where there is one", async () => {
    const one = { appId: 10, path: "a.jpg", address: "https://i/a", thumbnail: "https://i/s" };
    const screenshots = { count: async () => 1, range: async () => [one], report, subscribe: silent };
    await expect(readings({ screenshots }).screenshots?.latest(4)).resolves.toEqual([
      { appId: 10, address: "https://i/s" },
    ]);
  });

  it("are an empty list with none taken", async () => {
    const screenshots = { count: async () => 0, range, report, subscribe: silent };
    await expect(readings({ screenshots }).screenshots?.latest(4)).resolves.toEqual([]);
  });

  it.each([
    ["counts none of them", { count: async () => undefined, range }],
    [
      "leaves out a part of them",
      {
        count: async () => shots.length,
        range: async (start: number, end: number) => (start ? undefined : range(start, end)),
      },
    ],
  ])("fail where the client %s", async (_, answers) => {
    const screenshots = { ...answers, report, subscribe: silent };
    await expect(readings({ screenshots }).screenshots?.latest(4)).rejects.toThrow("screenshots");
  });

  it("are not known on a client that does not offer them", async () => {
    const screenshots = { report: () => ({ count: true, range: false }), subscribe: silent };
    await expect(readings({ screenshots }).screenshots?.latest(4)).resolves.toBeUndefined();
  });

  it("tell of one taken, and stop", () => {
    const { subscribe, tell, heard } = notice();
    const changed = vi.fn();
    const stop = readings({ screenshots: { subscribe } }).screenshots?.subscribe?.(changed);
    tell();
    stop?.();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(heard.size).toBe(0);
  });
});

describe("the free space for the widgets", () => {
  const report = () => ({ store: true });
  const installFolders = {
    report,
    list: () => [
      { index: 0, path: "/home/steam/", label: "Mine", mounted: true, freeBytes: 5, capacityBytes: 9 },
      { index: 1, path: "/run/media/card", mounted: true, freeBytes: 3 },
      { index: 2, path: "/run/media/gone", mounted: false, freeBytes: 3 },
      { index: 3, path: "/run/media/unread", mounted: true },
      { index: 4, path: "/mnt/new", label: "New", mounted: true, freeBytes: 2 },
    ],
  };
  const texts = { text: () => undefined };
  const libraries = [
    { id: "1001", label: "steam", category: "internal", mounted: true, path: "/home/steam" },
    { id: "2002", label: "Vault", sdCard: true, mounted: true, path: "/run/media/card" },
  ];

  it("has the names the library gives the folders, and the client's for one it lacks", async () => {
    const backend = fakeBackend({ get_library_locations: () => ({ libraries }) });
    await expect(readings({ installFolders, texts }, backend).storage?.()).resolves.toEqual([
      { id: "1001", name: "steam", freeBytes: 5, totalBytes: 9 },
      { id: "2002", name: "Vault", freeBytes: 3 },
      { id: "4", name: "New", freeBytes: 2 },
    ]);
  });

  it("has the client's names while the backend does not answer", async () => {
    const space = await readings({ installFolders, texts }).storage?.();
    expect(space?.map(({ name }) => name)).toEqual(["Mine", "/run/media/card", "New"]);
  });

  it("is not known on a client that keeps no folders", async () => {
    const none = { report: () => ({ store: false }) };
    await expect(readings({ installFolders: none, texts }).storage?.()).resolves.toBeUndefined();
  });

  it("fails before the client lists its folders", async () => {
    const none = { list: () => undefined, report };
    await expect(readings({ installFolders: none, texts }).storage?.()).rejects.toThrow("folders");
  });
});

describe("how many people play", () => {
  const players = (answer: unknown) =>
    readings({}, fakeBackend({ get_player_count: () => answer })).players?.(10);

  it("is the count in Steam's answer, asked of the backend by the app's id", async () => {
    const asked = vi.fn(() => ({ ok: true, body: { response: { result: 1, player_count: 12 } } }));
    const port = readings({}, fakeBackend({ get_player_count: asked }));
    await expect(port.players?.(10)).resolves.toBe(12);
    expect(asked).toHaveBeenCalledWith({ appid: 10 });
  });

  it("is not known where Steam does not count the app", async () => {
    await expect(players({ ok: true, body: { response: { result: 42 } } })).resolves.toBeUndefined();
  });

  it("fails where Steam was not reached", async () => {
    await expect(players({ ok: false, failure: "offline" })).rejects.toThrow("players");
    await expect(readings({}).players?.(10)).rejects.toThrow("players");
  });
});

describe("the client's screens", () => {
  it("open by name, and a refusal is only logged", () => {
    const open = vi.fn(({ appId }: { appId?: number }) =>
      appId === 0 ? { ok: false, reason: "bad-path" } : { ok: true },
    );
    const warn = vi.fn();
    const screens = { screens: () => ["power", "achievements"], open };
    const port = clientScreensPort(screens as unknown as Client["screens"], { ...quietLog, warn });
    expect([port.offers("power"), port.offers("friends")]).toEqual([true, false]);
    port.open("power");
    port.open("achievements", 10);
    expect(open.mock.calls).toEqual([[{ screen: "power" }], [{ screen: "achievements", appId: 10 }]]);
    expect(warn).not.toHaveBeenCalled();
    port.open("achievements");
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
