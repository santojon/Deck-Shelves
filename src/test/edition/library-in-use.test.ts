import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answered, game, library } from "./bound-library";
import { fakeGuard } from "./fake-guard";

const games = (count: number, more: Record<string, unknown> = {}) =>
  Array.from({ length: count }, (_, i) =>
    game({ appid: 100 + i, display_name: `Game ${i}`, ...more }),
  );

const playing = (appId: number) => ({ m_persona: { m_unGamePlayedAppID: appId } });

function bound(apps = games(35), friends: unknown[] = []) {
  const power = fakeGuard();
  const made = library({ apps, friends }, { guard: power.guard });
  const requested: number[] = [];
  const achievements: string[] = [];
  Object.assign(made.fake.scope.appDetailsStore, {
    async RequestAppDetails(appId: number) {
      requested.push(appId);
      made.fake.details.set(appId, { details: { strDeveloperName: `Studio ${appId}` } });
    },
  });
  Object.assign(made.fake.scope.SteamClient.Apps, {
    async GetMyAchievementsForApp(appId: string) {
      achievements.push(appId);
      return { data: { rgAchievements: [{ bAchieved: true }, { bAchieved: false }] } };
    },
  });
  const heard: { apps?: readonly number[] }[] = [];
  made.port.subscribe((change) => heard.push(change));
  return { ...made, power, requested, achievements, heard };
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
