// What the user's friends play, from the client's own list of them. It is read when asked and
// kept for a while; while a shelf on show reads it, the library reads it again on a timer.
import type { FriendInApp, FriendsActivity } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { itemsOf, positiveOf, textOf, tried } from "../../client/values";
import { STEAM_AVATARS_BASE } from "../../constants";
import { memberOf } from "../shape";

const KEPT_MS = 90_000;
const RECENT_DAYS = 14;
const DAY_S = 86_400;

interface Read {
  readonly activity: FriendsActivity;
  readonly now: ReadonlyMap<number, readonly FriendInApp[]>;
  readonly recently: ReadonlyMap<number, readonly FriendInApp[]>;
}

/** One friend seen in one app, now or in the last two weeks. */
interface Sighting {
  readonly appId: number;
  readonly friend: FriendInApp;
  readonly now: boolean;
}

function friendOf(entry: unknown): FriendInApp {
  const hash = textOf(memberOf(memberOf(entry, "m_persona"), "m_strAvatarHash"));
  return hash === undefined ? {} : { avatar: `${STEAM_AVATARS_BASE}/${hash}_medium.jpg` };
}

// The app a friend was last seen in counts for two weeks; with no time kept, it still counts.
function lastSeen(entry: unknown, cutoff: number): number | undefined {
  const at = positiveOf(memberOf(entry, "m_dtLastSeenPlaying"));
  const stale = at !== undefined && at < cutoff;
  return stale ? undefined : positiveOf(memberOf(entry, "m_nAppIDLastSeenPlaying"));
}

function sightings(entry: unknown, cutoff: number): Sighting[] {
  const friend = friendOf(entry);
  const playing = positiveOf(memberOf(memberOf(entry, "m_persona"), "m_unGamePlayedAppID"));
  const apps = Array.from(new Set([playing, lastSeen(entry, cutoff)])).flatMap((id) => id ?? []);
  return apps.map((appId) => ({ appId, friend, now: appId === playing }));
}

function byApp(seen: readonly Sighting[]): Map<number, FriendInApp[]> {
  const friends = new Map<number, FriendInApp[]>();
  for (const { appId, friend } of seen) friends.set(appId, [...(friends.get(appId) ?? []), friend]);
  return friends;
}

function read(friends: unknown, nowMs: number): Read {
  const cutoff = nowMs / 1000 - RECENT_DAYS * DAY_S;
  const seen = itemsOf(friends).flatMap((entry) => sightings(entry, cutoff));
  const now = byApp(seen.filter((sighting) => sighting.now));
  const recently = byApp(seen);
  const playingNow = Object.fromEntries(Array.from(now, ([appId, list]) => [appId, list.length]));
  return { activity: { playingNow, playedRecently: Array.from(recently.keys()) }, now, recently };
}

const NOBODY: Read = {
  activity: { playingNow: {}, playedRecently: [] },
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
    const friends = tried(() => memberOf(client.friends, "allFriends"));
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
