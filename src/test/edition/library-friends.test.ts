import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { library } from "./bound-library";

const NOW = Date.parse("2026-03-01T12:00:00Z");
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000);
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000);
const AVATARS = "https://avatars.steamstatic.com";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

// A friend in a game now, and one last seen in a game at some time.
const playing = (appId: number, avatar?: string) => ({
  m_persona: { m_unGamePlayedAppID: appId, m_strAvatarHash: avatar },
});
const seen = (appId: number, at?: Date, avatar?: string) => ({
  m_persona: { m_unGamePlayedAppID: 0, m_strAvatarHash: avatar },
  m_nAppIDLastSeenPlaying: appId,
  m_dtLastSeenPlaying: at,
});

describe("the friends' activity", () => {
  it("counts the friends in each game now, and lists the games played now or lately", () => {
    const { port } = library({
      friends: [playing(10), playing(10), playing(20), seen(30, minutesAgo(3)), seen(40, daysAgo(13))],
    });
    expect(port.friends?.()).toEqual({
      playingNow: { "10": 2, "20": 1 },
      playedRecently: [10, 20, 30, 40],
      lastPlayed: {
        "10": NOW,
        "20": NOW,
        "30": minutesAgo(3).getTime(),
        "40": daysAgo(13).getTime(),
      },
    });
  });

  it("leaves out a game a friend was last seen in over thirty days ago, or at no time kept", () => {
    const { port } = library({ friends: [seen(30, daysAgo(31)), seen(40)] });
    expect(port.friends?.()).toEqual({ playingNow: {}, playedRecently: [], lastPlayed: {} });
  });

  it("gives the latest time any friend played a game", () => {
    const { port } = library({ friends: [seen(30, daysAgo(2)), seen(30, minutesAgo(5))] });
    expect(port.friends?.().lastPlayed).toEqual({ "30": minutesAgo(5).getTime() });
  });

  it("gives the friends in a game now, or now and lately, each with an avatar's address", () => {
    const { port } = library({
      friends: [playing(10, "aa11"), seen(10, minutesAgo(1), "bb22"), playing(10)],
    });
    expect(port.friendsIn?.(10, false)).toEqual([{ avatar: `${AVATARS}/aa11_medium.jpg` }, {}]);
    expect(port.friendsIn?.(10, true)).toEqual([
      { avatar: `${AVATARS}/aa11_medium.jpg` },
      { avatar: `${AVATARS}/bb22_medium.jpg` },
      {},
    ]);
    expect(port.friendsIn?.(99, true)).toEqual([]);
  });

  it("counts a friend once in the game they play and were last seen in", () => {
    const both = { ...playing(10), m_nAppIDLastSeenPlaying: 10, m_dtLastSeenPlaying: minutesAgo(1) };
    const { port } = library({ friends: [both] });
    expect(port.friends?.()).toEqual({
      playingNow: { "10": 1 },
      playedRecently: [10],
      lastPlayed: { "10": NOW },
    });
    expect(port.friendsIn?.(10, true)).toHaveLength(1);
  });

  it("skips an entry of another shape without losing the others", () => {
    const { port } = library({ friends: [undefined, 7, { m_persona: "moved" }, playing(10)] });
    expect(port.friends?.().playingNow).toEqual({ "10": 1 });
  });

  it("reads the client's list again only after a minute and a half", () => {
    const friends: unknown[] = [playing(10)];
    const { port } = library({ friends });
    expect(port.friends?.().playingNow).toEqual({ "10": 1 });

    friends.push(playing(20));
    vi.advanceTimersByTime(89_000);
    expect(port.friends?.().playingNow).toEqual({ "10": 1 });
    vi.advanceTimersByTime(1_000);
    expect(port.friends?.().playingNow).toEqual({ "10": 1, "20": 1 });
    // Once the collections are no longer compared, no timer is left.
    vi.advanceTimersByTime(10 * 60_000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("says nobody plays on a client that has no list yet, and asks again on the next read", () => {
    const { fake, port } = library({ friends: [playing(10)] });
    const store = fake.scope.friendStore;
    Reflect.deleteProperty(fake.scope, "friendStore");
    expect(port.friends?.()).toEqual({ playingNow: {}, playedRecently: [], lastPlayed: {} });
    expect(port.friendsIn?.(10, true)).toEqual([]);

    Object.assign(fake.scope, { friendStore: store });
    expect(port.friends?.().playingNow).toEqual({ "10": 1 });
  });
});
