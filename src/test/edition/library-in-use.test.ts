import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answered, game, library } from "./bound-library";
import { fakeGuard } from "./fake-guard";

const games = (count: number, more: Record<string, unknown> = {}) =>
  Array.from({ length: count }, (_, i) =>
    game({ appid: 100 + i, display_name: `Game ${i}`, ...more }),
  );

const playing = (appId: number) => ({ m_persona: { m_unGamePlayedAppID: appId } });

const TWO = [
  { strID: "FIRST", bAchieved: true },
  { strID: "SECOND", bAchieved: false },
];

function bound(apps = games(35), friends: unknown[] = []) {
  const power = fakeGuard();
  const made = library({ apps, friends }, { guard: power.guard });
  const requested: number[] = [];
  const achievements: string[] = [];
  const client = {
    readsAchievements: true,
    gives: TWO,
    neverReads: new Set<string>(),
    answersIn: 0,
  };
  Object.assign(made.fake.scope.appDetailsStore, {
    async RequestAppDetails(appId: number) {
      requested.push(appId);
      made.fake.details.set(appId, { details: { strDeveloperName: `Studio ${appId}` } });
    },
  });
  Object.assign(made.fake.scope.SteamClient.Apps, {
    async GetMyAchievementsForApp(appId: string) {
      achievements.push(appId);
      if (client.answersIn > 0) await new Promise((done) => setTimeout(done, client.answersIn));
      if (!client.readsAchievements || client.neverReads.has(appId)) return undefined;
      return { result: 1, data: { rgAchievements: client.gives } };
    },
  });
  const heard: { apps?: readonly number[] }[] = [];
  made.port.subscribe((change) => heard.push(change));
  return { ...made, power, requested, achievements, client, heard };
}

const step = () => vi.advanceTimersByTimeAsync(1_000);

describe("what the library loads for the shelves on show", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("loads nothing while no shelf reads what costs a call per app", async () => {
    const at = bound();
    at.port.fieldsInUse?.(["game.name", "game.installed"]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(at.requested).toEqual([]);
    expect(at.achievements).toEqual([]);
  });

  it("asks the client for the details of the games a shelf reads the developers of, thirty at a time", async () => {
    const at = bound();
    await answered();
    expect(at.port.apps()[0]?.developers).toBeUndefined();
    at.port.fieldsInUse?.(["game.developers"]);
    await step();
    expect(at.requested).toHaveLength(30);
    await step();
    expect(at.requested).toHaveLength(35);
    // The apps of steps in a row are told once, all of them.
    await vi.advanceTimersByTimeAsync(5_000);
    expect(at.heard).toContainEqual({ apps: at.requested });
    expect(at.port.apps().find((app) => app.appId === 100)?.developers).toEqual(["Studio 100"]);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(at.requested).toHaveLength(35);
    expect(at.power.polls.size).toBe(0);
  });

  it("asks only for games, and never twice for one", async () => {
    const at = bound([...games(2), game({ appid: 7, app_type: 1073741824, display_name: "Tool" })]);
    at.port.fieldsInUse?.(["game.publishers"]);
    await step();
    at.port.fieldsInUse?.([]);
    at.port.fieldsInUse?.(["game.publishers"]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(at.requested).toEqual([100, 101]);
  });

  it("waits while a game runs and goes on after it", async () => {
    const at = bound();
    at.port.fieldsInUse?.(["game.developers"]);
    at.power.run(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(at.requested).toEqual([]);
    at.power.run(false);
    await step();
    expect(at.requested).toHaveLength(30);
  });

  it("stops loading once no shelf on show reads those fields", async () => {
    const at = bound();
    at.port.fieldsInUse?.(["game.developers"]);
    at.port.fieldsInUse?.([]);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(at.requested).toEqual([]);
  });

  it("asks nothing of a client that cannot load details or tell achievements, and lets go", async () => {
    const power = fakeGuard();
    const made = library({ apps: [game({ minutes_playtime_forever: 90 })] }, { guard: power.guard });
    made.port.fieldsInUse?.(["game.developers", "game.achievementPercent"]);
    await step();
    expect(power.polls.size).toBe(0);
    expect(made.port.apps()[0]).not.toHaveProperty("developers");
    expect(made.port.apps()[0]).not.toHaveProperty("achievementPercent");
  });

  it("reads the user's achievements in the games played, and lists them with the games", async () => {
    const at = bound([
      game({ minutes_playtime_forever: 90 }),
      game({ appid: 11, display_name: "Unplayed" }),
    ]);
    at.port.fieldsInUse?.(["game.achievementPercent"]);
    await step();
    expect(at.achievements).toEqual(["10"]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(at.port.apps().find((app) => app.appId === 10)).toMatchObject({
      achievementsUnlocked: 1,
      achievementPercent: 50,
    });
    expect(at.port.apps().find((app) => app.appId === 11)?.achievementPercent).toBeUndefined();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(at.achievements).toEqual(["10"]);
  });

  describe("where the client did not read a game's achievements", () => {
    const FIELDS = ["game.achievementsUnlocked"];
    const late = (count = 1, more = {}) => {
      const at = bound(games(count, { minutes_playtime_forever: 90, ...more }));
      at.client.readsAchievements = false;
      return at;
    };
    const unlocked = ({ port }: ReturnType<typeof bound>) => port.apps()[0]?.achievementsUnlocked;

    it("asks again later, and lists them once they are read", async () => {
      const at = late();
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(at.achievements).toHaveLength(1);
      expect(at.heard).toEqual([]);
      at.client.readsAchievements = true;
      await vi.advanceTimersByTimeAsync(40_000);
      expect(at.achievements).toHaveLength(2);
      expect(unlocked(at)).toBe(1);
      expect(at.power.polls.size).toBe(0);
    });

    it("asks a client that reads none for the next two games, ever more seldom, until it reads", async () => {
      const at = late(20);
      at.port.fieldsInUse?.(FIELDS);
      const asked = [];
      for (const ms of [8_000, 2_000, 16_000, 32_000, 1_000]) {
        await vi.advanceTimersByTimeAsync(ms);
        asked.push(at.achievements.length);
      }
      expect(asked).toEqual([8, 10, 12, 14, 14]);
      expect(new Set(at.achievements).size).toBe(14);
      at.client.readsAchievements = true;
      await vi.advanceTimersByTimeAsync(600_000);
      expect(at.port.apps().every((app) => app.achievementsUnlocked === 1)).toBe(true);
      expect(at.achievements).toHaveLength(34);
      expect(at.power.polls.size).toBe(0);
    });

    it("does not take a game without any for a client that reads again", async () => {
      const none = { minutes_playtime_forever: 90, m_setStoreCategories: new Set([1]) };
      const at = bound([
        ...games(30, { minutes_playtime_forever: 90 }),
        game({ appid: 50, ...none }),
        game({ appid: 51, ...none }),
      ]);
      at.client.readsAchievements = false;
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(3_600_000);
      expect(at.achievements.length).toBeLessThan(32);
    });

    const expectRead = (at: ReturnType<typeof bound>, read: number) =>
      expect(at.port.apps().filter((app) => app.achievementsUnlocked === 1)).toHaveLength(read);
    const never = (from: number, to: number) =>
      new Set(games(40).slice(from, to).map(({ appid }) => String(appid)));

    it("reads the one game it can among ten it never reads, though it began late", async () => {
      const at = late(11);
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(20_000);
      at.client.readsAchievements = true;
      at.client.neverReads = new Set([...never(0, 7), ...never(8, 11)]);
      await vi.advanceTimersByTimeAsync(15 * 60_000);
      expectRead(at, 1);
    });

    it("reads the last game past twenty it never reads", async () => {
      const at = late(21);
      at.client.readsAchievements = true;
      at.client.neverReads = never(0, 20);
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(15 * 60_000);
      expectRead(at, 1);
    });

    it("goes on with the others when the game it read stops being read", async () => {
      const at = late(31);
      at.client.readsAchievements = true;
      at.client.neverReads = never(1, 31);
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(60_000);
      at.client.neverReads = never(0, 1);
      await vi.advanceTimersByTimeAsync(15 * 60_000);
      expectRead(at, 31);
    });

    it("asks for every game left soon after the first answer that ends a long silence", async () => {
      const at = late(5);
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(3_600_000);
      at.client.readsAchievements = true;
      await vi.advanceTimersByTimeAsync(6 * 60_000);
      expectRead(at, 5);
    });

    it("counts an answer later than the wait for it", async () => {
      const at = late(20);
      at.client.readsAchievements = true;
      at.client.answersIn = 12_000;
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(120_000);
      expectRead(at, 20);
      expect(at.achievements).toHaveLength(20);
    });

    describe("once another account signs in", () => {
      const [FIRST, SECOND] = ["76561198000000042", "76561198000000043"];

      /** Shelves over a client with `FIRST` signed in, and what signs another in. */
      function signedIn(count: number) {
        const at = late(count);
        at.client.readsAchievements = true;
        const users = new Set<() => void>();
        const signIn = (id: string) => {
          at.fake.state.account = id;
          for (const listener of users) listener();
        };
        Object.assign(at.fake.scope.SteamClient, {
          User: {
            RegisterForLoginUsersChanged(listener: () => void) {
              users.add(listener);
              return { unregister: () => users.delete(listener) };
            },
          },
        });
        at.fake.state.account = FIRST;
        at.port.fieldsInUse?.(FIELDS);
        return { ...at, signIn, users };
      }

      it("forgets what it read and reads it again, as many at a time as ever", async () => {
        const at = signedIn(20);
        await vi.advanceTimersByTimeAsync(10_000);
        expectRead(at, 20);
        at.signIn(FIRST);
        expectRead(at, 20);
        at.signIn(SECOND);
        expectRead(at, 0);
        const asked = [];
        for (const ms of [0, 1_000, 1_000, 1_000, 60_000]) {
          await vi.advanceTimersByTimeAsync(ms);
          asked.push(at.achievements.length);
        }
        expect(asked).toEqual([20, 28, 36, 40, 40]);
        expectRead(at, 20);
      });

      it("lists them no more at once, right after the library changed too", async () => {
        const at = signedIn(20);
        await vi.advanceTimersByTimeAsync(10_000);
        at.fake.send("overviews");
        at.fake.send("overviews");
        expectRead(at, 20);
        at.heard.length = 0;
        at.signIn(SECOND);
        expectRead(at, 0);
        expect(at.heard).toEqual([{ apps: games(20).map(({ appid }) => appid) }]);
      });

      it("sees one the notice came too early for, once a shelf reads them again", async () => {
        const at = signedIn(5);
        await vi.advanceTimersByTimeAsync(5_000);
        at.signIn(FIRST);
        at.fake.state.account = SECOND;
        expectRead(at, 5);
        at.port.fieldsInUse?.(FIELDS);
        expectRead(at, 0);
        await vi.advanceTimersByTimeAsync(5_000);
        expectRead(at, 5);
        expect(at.achievements).toHaveLength(10);
      });

      it("drops an answer on its way for the one before, even once that one is back", async () => {
        const at = signedIn(1);
        at.client.answersIn = 5_000;
        await vi.advanceTimersByTimeAsync(2_000);
        at.signIn(SECOND);
        at.client.answersIn = 60_000;
        await vi.advanceTimersByTimeAsync(6_000);
        expectRead(at, 0);
        at.signIn(FIRST);
        at.client.answersIn = 0;
        await vi.advanceTimersByTimeAsync(11_000);
        expectRead(at, 1);
        expect(at.achievements).toHaveLength(3);
        at.client.readsAchievements = false;
        at.signIn(SECOND);
        await vi.advanceTimersByTimeAsync(80_000);
        expectRead(at, 0);
      });

      it("asks for the games it had given up on too", async () => {
        const at = signedIn(20);
        at.client.neverReads = never(0, 12);
        await vi.advanceTimersByTimeAsync(15 * 60_000);
        expectRead(at, 8);
        at.client.neverReads = new Set();
        at.signIn(SECOND);
        await vi.advanceTimersByTimeAsync(20_000);
        expectRead(at, 20);
      });

      it("asks no sooner while the client reads none", async () => {
        const at = signedIn(20);
        at.client.readsAchievements = false;
        await vi.advanceTimersByTimeAsync(3_600_000);
        const before = at.achievements.length;
        at.signIn(SECOND);
        await vi.advanceTimersByTimeAsync(300_000);
        expect(at.achievements.length - before).toBeLessThanOrEqual(1);
      });

      it("reads nothing again while no shelf reads them, and lets go when the library stops", async () => {
        const at = signedIn(5);
        await vi.advanceTimersByTimeAsync(5_000);
        at.port.fieldsInUse?.([]);
        at.signIn(SECOND);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(at.achievements).toHaveLength(5);
        expectRead(at, 0);
        at.stop();
        expect(at.users.size).toBe(0);
      });
    });

    it("reads a game again once its date changes, even one ahead of the clock", async () => {
      const played = (seconds: number) =>
        game({
          appid: 100,
          minutes_playtime_forever: 90,
          rt_last_time_played: Math.floor(Date.now() / 1000) + seconds,
        });
      const at = bound([played(3_600)]);
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(600_000);
      expect(at.achievements).toHaveLength(1);
      at.fake.scope.appStore.m_mapApps.set(100, played(0));
      at.fake.send("overviews");
      await vi.advanceTimersByTimeAsync(5_000);
      at.port.fieldsInUse?.([...FIELDS, "game.name"]);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(at.achievements).toHaveLength(2);
    });

    describe("for games never read while others are", () => {
      /** Twenty games, the first twelve not read for now, asked for a few times already. */
      async function settled() {
        const at = late(20);
        at.client.readsAchievements = true;
        at.client.neverReads = never(0, 12);
        const unlocks = new Set<() => void>();
        Object.assign(at.fake.scope.SteamClient.GameSessions, {
          RegisterForAchievementNotification(listener: () => void) {
            unlocks.add(listener);
            return { unregister: () => unlocks.delete(listener) };
          },
        });
        at.port.fieldsInUse?.(FIELDS);
        await vi.advanceTimersByTimeAsync(20 * 60_000);
        const asked = at.achievements.length;
        const askedSince = () => at.achievements.slice(asked);
        return { ...at, asked, askedSince, unlocks };
      }

      it("asks for them ever more seldom, and lists nothing of them", async () => {
        const at = await settled();
        expectRead(at, 8);
        expect(at.asked).toBeLessThan(65);
        at.port.fieldsInUse?.([]);
        at.port.fieldsInUse?.(FIELDS);
        await vi.advanceTimersByTimeAsync(80 * 60_000);
        expect(at.askedSince().length).toBeLessThanOrEqual(1);
        expect(at.port.apps()[0]).not.toHaveProperty("achievementsUnlocked");
        expect(at.port.apps()[0]).not.toHaveProperty("achievementPercent");
      });

      it("asks again soon once the game is played, with no shelf changed", async () => {
        const at = await settled();
        const more = { minutes_playtime_forever: 95, rt_last_time_played: 1_700_000_000 };
        at.fake.scope.appStore.m_mapApps.set(103, game({ appid: 103, ...more }));
        at.client.neverReads = new Set();
        at.fake.send("overviews");
        await vi.advanceTimersByTimeAsync(10_000);
        expect(at.askedSince().at(-1)).toBe("103");
        expectRead(at, 9);
      });

      it("asks again once an achievement is unlocked in it", async () => {
        const at = await settled();
        at.client.neverReads = new Set();
        Object.assign(at.fake.scope, { SteamUIStore: { RunningApps: [{ appid: 103 }] } });
        for (const listener of at.unlocks) listener();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(at.askedSince().at(-1)).toBe("103");
        expectRead(at, 9);
        at.stop();
        expect(at.unlocks.size).toBe(0);
      });
    });

    /** The same draws at every run of the test. */
    function drawn() {
      let seed = 7;
      return () => {
        seed = (seed * 16_807) % 2_147_483_647;
        return seed / 2_147_483_647;
      };
    }

    const HOUR = 3_600_000;

    /** A large library: a quarter read at once, a quarter once `lateMs` passed, and half never. */
    function largeLibrary(lateMs: number) {
      const ids = Array.from({ length: 400 }, (_, i) => 100 + i);
      const at = bound(ids.map((appid) => game({ appid, minutes_playtime_forever: 90 })));
      const quarter = (rest: number) => ids.filter((id) => id % 4 === rest).map(String);
      at.client.neverReads = new Set([...quarter(1), ...quarter(2), ...quarter(3)]);
      setTimeout(() => {
        at.client.neverReads = new Set([...quarter(2), ...quarter(3)]);
      }, lateMs);
      at.port.fieldsInUse?.(FIELDS);
      return at;
    }

    it.each([2, 5, 10, 60])("reads every game only read after %i minutes", async (minutes) => {
      const at = largeLibrary(minutes * 60_000);
      await vi.advanceTimersByTimeAsync(4 * HOUR);
      expectRead(at, 200);
    });

    it("asks for the ones never read a few times in hours, and hardly more in a day", async () => {
      const at = largeLibrary(0);
      await vi.advanceTimersByTimeAsync(4 * HOUR);
      const asked = at.achievements.length;
      expect(asked).toBeLessThan(1_400);
      await vi.advanceTimersByTimeAsync(22 * HOUR);
      expect(at.achievements.length).toBeGreaterThan(asked + 400);
      expect(at.achievements.length).toBeLessThan(2_400);
      expectRead(at, 200);
    });

    it("reads every game of a client that fails now and then", async () => {
      const at = largeLibrary(30 * HOUR);
      const draw = drawn();
      at.client.neverReads = { has: () => draw() < 0.3 } as unknown as Set<string>;
      await vi.advanceTimersByTimeAsync(26 * HOUR);
      expectRead(at, 400);
    });

    it("reads the games it can behind many listed first that it never reads", async () => {
      const at = bound(
        Array.from({ length: 200 }, (_, i) =>
          game({ appid: 100 + i, minutes_playtime_forever: 90 }),
        ),
      );
      at.client.neverReads = new Set(Array.from({ length: 120 }, (_, i) => String(100 + i)));
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      expectRead(at, 80);
    });

    it("asks for the only game ever more seldom while the client reads none", async () => {
      const at = late(1);
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(HOUR);
      expect(at.achievements).toHaveLength(6);
      await vi.advanceTimersByTimeAsync(3 * HOUR);
      expect(at.achievements.length).toBeLessThan(15);
      at.client.readsAchievements = true;
      await vi.advanceTimersByTimeAsync(HOUR / 2);
      expectRead(at, 1);
    });

    it("takes none for one without any before the client is ready", async () => {
      const at = late(20);
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      at.client.readsAchievements = true;
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      expectRead(at, 20);
    });

    it("goes on with the others past games it never reads", async () => {
      const at = late(40);
      at.client.readsAchievements = true;
      at.client.neverReads = new Set(games(40).slice(8, 24).map(({ appid }) => String(appid)));
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(30_000);
      const read = at.port.apps().filter((app) => app.achievementsUnlocked === 1);
      expect(read).toHaveLength(24);
    });

    it("asks nothing once no shelf reads them, nor sooner when one does again", async () => {
      const at = late();
      at.port.fieldsInUse?.(FIELDS);
      await step();
      at.port.fieldsInUse?.([]);
      await vi.advanceTimersByTimeAsync(30_000);
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(at.achievements).toHaveLength(1);
      at.port.fieldsInUse?.([]);
      await vi.advanceTimersByTimeAsync(3_600_000);
      expect(at.achievements).toHaveLength(1);
    });

    it("asks at once for a game played meanwhile, when what the shelves read changes", async () => {
      const at = late();
      at.port.fieldsInUse?.(FIELDS);
      await step();
      at.fake.scope.appStore.m_mapApps.set(50, game({ appid: 50, minutes_playtime_forever: 1 }));
      at.fake.send("overviews");
      await vi.advanceTimersByTimeAsync(8_000);
      at.port.fieldsInUse?.([...FIELDS, "game.name"]);
      await step();
      expect(at.achievements).toEqual(["100", "50"]);
    });

    it("does not ask again for a game the client says has none", async () => {
      const at = late(1, { m_setStoreCategories: new Set([1]) });
      Object.assign(at.client, { readsAchievements: true, gives: [] });
      at.port.fieldsInUse?.(FIELDS);
      await vi.advanceTimersByTimeAsync(HOUR);
      expect(at.achievements).toHaveLength(1);
      expect(unlocked(at)).toBeUndefined();
    });

    it("asks seldom for a game it says nothing of while others are read", async () => {
      const at = late(20, { m_setStoreCategories: new Set([1]) });
      at.client.readsAchievements = true;
      at.client.neverReads = never(0, 5);
      at.port.fieldsInUse?.(FIELDS);
      const times = (id: string) => at.achievements.filter((one) => one === id).length;
      const asked = () => [...never(0, 5)].map(times);
      await vi.advanceTimersByTimeAsync(HOUR);
      expect(Math.max(...asked())).toBeLessThanOrEqual(4);
      await vi.advanceTimersByTimeAsync(3 * HOUR);
      expect(Math.max(...asked())).toBeLessThanOrEqual(6);
    });
  });

  it("reads the friends again every 90 s while a shelf reads them, and tells the games that changed", async () => {
    const friends: unknown[] = [playing(10)];
    const at = bound(games(1), friends);
    expect(at.port.friends?.().playingNow).toEqual({ "10": 1 });
    at.port.fieldsInUse?.(["game.friendsPlayingNow"]);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(at.heard).toEqual([]);
    friends.push(playing(20));
    await vi.advanceTimersByTimeAsync(90_000);
    expect(at.heard).toContainEqual({ apps: [20] });
    expect(at.port.friends?.().playingNow).toEqual({ "10": 1, "20": 1 });
    at.port.fieldsInUse?.([]);
    friends.push(playing(30));
    await vi.advanceTimersByTimeAsync(180_000);
    expect(at.heard).not.toContainEqual({ apps: [30] });
  });

  describe("for the scheduled updates and the private games", () => {
    const OUTDATED = { per_client_data: [{ clientid: "0", installed: true, display_status: 19 }] };
    const queued = (appid: number, more: Record<string, unknown> = {}) => ({
      appid,
      completed: false,
      deferred_time: 0,
      queue_index: 0,
      ...more,
    });
    const LATER = { deferred_time: 1_790_000_000, queue_index: -1 };
    const fieldOf = (at: ReturnType<typeof bound>, field: "updatePending" | "updateScheduled") =>
      at.port.apps().map((app) => app[field]);

    it("takes a scheduled update for no pending one, whatever the shelves read", async () => {
      const at = bound(games(4, OUTDATED));
      at.fake.downloads.push(queued(100, LATER), queued(101), queued(102, { deferred_time: "?" }));
      await answered();
      expect(fieldOf(at, "updatePending")).toEqual([false, true, true, true]);
      expect(fieldOf(at, "updateScheduled")).toEqual([true, false, undefined, false]);
      expect(at.fake.listening("downloads")).toBe(0);
    });

    it("lists the scheduled update of every game while a shelf reads it", async () => {
      const at = bound(games(2));
      at.fake.downloads.push(queued(100, LATER));
      await answered();
      expect(fieldOf(at, "updateScheduled")).toEqual([undefined, undefined]);
      at.port.fieldsInUse?.(["game.updateScheduled"]);
      expect(at.heard).toEqual([]);
      expect(fieldOf(at, "updateScheduled")).toEqual([true, false]);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(at.heard).toContainEqual({});
    });

    it("reads the queue once for the games out of it, and anew at each listing", async () => {
      const at = bound(games(50));
      at.fake.downloads.push(queued(100, LATER));
      const queues = at.fake.scope.downloadsStore.m_DownloadItems;
      const read = vi.spyOn(queues, "get");
      await answered();
      at.port.fieldsInUse?.(["game.updateScheduled"]);
      expect(fieldOf(at, "updateScheduled").filter(Boolean)).toHaveLength(1);
      expect(read.mock.calls.length).toBeLessThan(6);
      at.fake.downloads.splice(0, 1, queued(101, LATER));
      at.fake.send("downloads");
      await vi.advanceTimersByTimeAsync(10_000);
      expect(fieldOf(at, "updateScheduled").slice(0, 3)).toEqual([false, true, false]);
    });

    it("hears them once for both filters, until no shelf reads either", async () => {
      const at = bound(games(1, OUTDATED));
      at.port.fieldsInUse?.(["game.updatePending"]);
      at.port.fieldsInUse?.(["game.updatePending", "game.updateScheduled"]);
      expect(at.fake.listening("downloads")).toBe(1);
      await vi.advanceTimersByTimeAsync(10_000);
      const moved = async (...items: unknown[]) => {
        at.heard.length = 0;
        at.fake.downloads.splice(0, at.fake.downloads.length, ...items);
        at.fake.send("downloads");
        await vi.advanceTimersByTimeAsync(10_000);
        const [app] = at.port.apps();
        return [at.heard.length, app?.updatePending, app?.updateScheduled];
      };
      expect(await moved(queued(100, LATER))).toEqual([1, false, true]);
      expect(await moved(queued(100))).toEqual([1, true, false]);
      expect(await moved(queued(100, LATER))).toEqual([1, false, true]);
      expect(await moved()).toEqual([1, true, false]);
      at.port.fieldsInUse?.([]);
      expect(at.fake.listening("downloads")).toBe(0);
      at.port.fieldsInUse?.(["game.updateScheduled"]);
      at.stop();
      expect(at.fake.listening("downloads")).toBe(0);
    });

    it("asks which games are private only while a shelf reads it", async () => {
      const at = bound(games(2));
      const answer = { data: undefined as number[] | undefined };
      const isPrivate = vi.fn((appId: number) => answer.data?.includes(appId) === true);
      Object.assign(at.fake.scope.appStore, {
        BIsAppPrivate: isPrivate,
        m_privateAppsObserver: { getCurrentResult: () => answer },
      });
      const privates = () => at.port.apps().map((app) => app.private);
      expect(at.port.untold?.()).toEqual(["game.private"]);
      await answered();
      expect(privates()).toEqual([undefined, undefined]);
      expect(isPrivate).not.toHaveBeenCalled();
      at.port.fieldsInUse?.(["game.private"]);
      expect(privates()).toEqual([undefined, undefined]);
      answer.data = [101];
      at.fake.send("overviews");
      await vi.advanceTimersByTimeAsync(5_000);
      expect(privates()).toEqual([false, true]);
      expect(at.port.untold?.()).toEqual([]);
      expect(at.port.privateApps).toBeUndefined();
    });
  });

  it("lets go of its timers when the library stops", async () => {
    const at = bound();
    at.port.fieldsInUse?.([
      "game.developers",
      "game.friendsPlayingNow",
      "game.achievementsUnlocked",
    ]);
    expect(at.power.polls.size).toBe(3);
    at.stop();
    expect(at.power.polls.size).toBe(0);
  });
});
