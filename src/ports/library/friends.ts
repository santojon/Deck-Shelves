// What the user's friends play, from the client's own list of them. It is read when asked and
// kept for a while; while a shelf on show reads it, the library reads it again on a timer.
import type { FriendInApp, FriendsActivity } from "@deck-shelves/core";
import type { Friend } from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { positiveOf, textOf } from "../../client/values";
import { STEAM_AVATARS_BASE } from "../../constants";

const KEPT_MS = 90_000;
// The longest window a shelf's filter offers for a game friends played lately; the filter keeps
// its own window over `lastPlayed`.
const RECENT_MS = 30 * 86_400_000;

interface Read {
  readonly activity: FriendsActivity;
  readonly now: ReadonlyMap<number, readonly FriendInApp[]>;
  readonly recently: ReadonlyMap<number, readonly FriendInApp[]>;
}

/** One friend seen in one app, now or when they last stopped playing it. */
interface Sighting {
  readonly appId: number;
  readonly friend: FriendInApp;
  readonly now: boolean;
  /** When, in milliseconds since the epoch. */
  readonly at: number;
}

function friendOf(entry: Friend): FriendInApp {
  const hash = textOf(entry.avatarHash);
  return hash === undefined ? {} : { avatar: `${STEAM_AVATARS_BASE}/${hash}_medium.jpg` };
}

// The client keeps when a friend stopped playing only for a stop it saw while running; without
// that time, the app they were last seen in does not count.
function lastSeen(entry: Friend, cutoff: number): { appId: number; at: number } | undefined {
  const at = positiveOf(entry.lastSeenPlayingAt);
  const appId = positiveOf(entry.lastSeenPlayingAppId);
  return at !== undefined && at >= cutoff && appId !== undefined ? { appId, at } : undefined;
}

function sightings(entry: Friend, nowMs: number): Sighting[] {
  const friend = friendOf(entry);
  const playing = positiveOf(entry.playingAppId);
  const seen = lastSeen(entry, nowMs - RECENT_MS);
  const now = playing === undefined ? [] : [{ appId: playing, friend, now: true, at: nowMs }];
  const before = seen && seen.appId !== playing ? [{ ...seen, friend, now: false }] : [];
  return [...now, ...before];
}

function byApp(seen: readonly Sighting[]): Map<number, FriendInApp[]> {
  const friends = new Map<number, FriendInApp[]>();
  for (const { appId, friend } of seen) friends.set(appId, [...(friends.get(appId) ?? []), friend]);
  return friends;
}

// The last time any friend played each app: now for a game played now.
function lastPlayedOf(seen: readonly Sighting[]): Record<string, number> {
  const last: Record<string, number> = {};
  for (const { appId, at } of seen) last[appId] = Math.max(last[appId] ?? 0, at);
  return last;
}

function read(friends: readonly Friend[], nowMs: number): Read {
  const seen = friends.flatMap((entry) => sightings(entry, nowMs));
  const now = byApp(seen.filter((sighting) => sighting.now));
  const recently = byApp(seen);
  const playingNow = Object.fromEntries(Array.from(now, ([appId, list]) => [appId, list.length]));
  const activity = {
    playingNow,
    playedRecently: Array.from(recently.keys()),
    lastPlayed: lastPlayedOf(seen),
  };
  return { activity, now, recently };
}

const NOBODY: Read = {
  activity: { playingNow: {}, playedRecently: [], lastPlayed: {} },
  now: new Map(),
  recently: new Map(),
};

// The apps whose friends playing now, or lately, are not the same in the two reads.
function moved(before: FriendsActivity, after: FriendsActivity): number[] {
  const apps = new Set([...Object.keys(before.playingNow), ...Object.keys(after.playingNow)]);
  const now = [...apps].filter((app) => before.playingNow[app] !== after.playingNow[app]);
  const lately = new Set(before.playedRecently);
  const added = after.playedRecently.filter((app) => !lately.delete(app));
  return [...new Set([...now.map(Number), ...added, ...lately])];
}

/** The two readers over the client's friends, and a read made now in place of the kept one. */
export function friendsOf(client: Pick<Client, "friends">) {
  let kept = NOBODY;
  let until = Number.NEGATIVE_INFINITY;
  const readNow = (): Read | undefined => {
    const friends = client.friends.friends();
    // A client that has not made its list yet is asked again on the next read.
    if (friends === undefined) return undefined;
    kept = read(friends, Date.now());
    until = Date.now() + KEPT_MS;
    return kept;
  };
  const current = (): Read => (Date.now() < until ? kept : (readNow() ?? NOBODY));
  return {
    friends: () => current().activity,
    friendsIn: (appId: number, recent: boolean): readonly FriendInApp[] =>
      (recent ? current().recently : current().now).get(appId) ?? [],
    /** Reads the friends again; the answer names the apps whose friends changed. */
    renewFriends(): number[] {
      const before = kept.activity;
      const after = readNow();
      return after ? moved(before, after.activity) : [];
    },
  };
}
