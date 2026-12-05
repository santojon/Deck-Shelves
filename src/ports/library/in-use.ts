// What the client gives of an app only once asked, loaded while a shelf on show reads it, a few at
// a time: the details that name its developers and publishers, and the user's achievements in it;
// and the friends' activity, read again every 90 s. All of it waits while a game runs.
import type { LibraryApp } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { itemsOf, tried } from "../../client/values";
import type { PowerGuard } from "../power";
import { memberOf, methodOf } from "../shape";

const DETAILS = ["game.developers", "game.publishers"];
const ACHIEVEMENTS = ["game.achievementPercent", "game.achievementsUnlocked"];
const FRIENDS = ["game.friendsPlayingNow", "game.friendsPlayedRecently", "game.friendsTrend"];

const DETAILS_AT_ONCE = 30;
const ACHIEVEMENTS_AT_ONCE = 8;
const STEP_MS = 1_000;
// A step the client does not answer in this time is let go.
const STEP_WITHIN_MS = 10_000;
const FRIENDS_MS = 90_000;

interface Achieved {
  readonly unlocked: number;
  readonly total: number;
  /** When they were read. */
  readonly at: number;
}

export interface InUseSources {
  readonly client: Client;
  readonly guard: PowerGuard;
  /** The apps the library lists now. */
  readonly apps: () => readonly LibraryApp[];
  /** These apps changed in what the client keeps. */
  readonly loaded: (apps: readonly number[]) => void;
  /** The friends' activity read again; the answer names the apps it changed for. */
  readonly friends: () => readonly number[];
  /** These apps' friends changed. */
  readonly friendsMoved: (apps: readonly number[]) => void;
}

const reads = (fields: ReadonlySet<string>, these: readonly string[]) =>
  these.some((field) => fields.has(field));

const steamGame = (app: LibraryApp) => app.kind === "game";

function within<T>(work: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<undefined>((done) => {
    timer = setTimeout(() => done(undefined), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

function countsOf(result: unknown, at: number): Achieved {
  const list = itemsOf(memberOf(memberOf(result, "data"), "rgAchievements"));
  const unlocked = list.filter((one) => memberOf(one, "bAchieved") === true).length;
  return { unlocked, total: list.length, at };
}

/** The work of one kind: a step at a time while it has something left, held while a game runs. */
function steps(guard: PowerGuard, name: string, step: () => Promise<boolean>) {
  let stop: (() => void) | undefined;
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    const more = await step().finally(() => {
      busy = false;
    });
    if (!more) end();
  };
  const end = () => {
    stop?.();
    stop = undefined;
  };
  return {
    start: () => {
      stop ??= guard.every(name, STEP_MS, run);
    },
    end,
  };
}

export function inUse(from: InUseSources) {
  const asked = new Set<number>();
  const achieved = new Map<number, Achieved>();
  let fields: ReadonlySet<string> = new Set();
  let stopFriends: (() => void) | undefined;

  // The client makes its stores as it starts: each is looked up when it is used.
  const achievementsOf = () =>
    methodOf(memberOf(from.client.steam, "Apps"), "GetMyAchievementsForApp");
  const wanted = (app: LibraryApp) => steamGame(app) && !app.developers && !asked.has(app.appId);

  async function detailsStep(): Promise<boolean> {
    const request = methodOf(from.client.appDetails, "RequestAppDetails");
    const missing = from.apps().filter(wanted);
    const asking = missing.slice(0, DETAILS_AT_ONCE).map((app) => app.appId);
    if (!request || asking.length === 0) return false;
    for (const appId of asking) asked.add(appId);
    await within(
      Promise.all(asking.map((appId) => Promise.resolve(tried(() => request(appId))))),
      STEP_WITHIN_MS,
    );
    from.loaded(asking);
    return missing.length > asking.length;
  }

  // A game played since its achievements were read is read again.
  const stale = (app: LibraryApp) => {
    const known = achieved.get(app.appId);
    return !known || (app.lastPlayed ?? 0) > known.at;
  };

  async function readAchievements(read: (id: string) => unknown, appId: number): Promise<void> {
    const result = await Promise.resolve(tried(() => read(String(appId))));
    achieved.set(appId, countsOf(result, Date.now()));
  }

  async function achievementsStep(): Promise<boolean> {
    const read = achievementsOf();
    const played = from.apps().filter((app) => steamGame(app) && (app.playtimeMinutes ?? 0) > 0);
    const todo = played
      .filter(stale)
      .slice(0, ACHIEVEMENTS_AT_ONCE)
      .map((app) => app.appId);
    if (!read || todo.length === 0) return false;
    const each = todo.map((appId) => readAchievements(read, appId));
    await within(Promise.all(each), STEP_WITHIN_MS);
    from.loaded(todo);
    return true;
  }

  const details = steps(from.guard, "the apps' details", detailsStep);
  const achievements = steps(from.guard, "the achievements", achievementsStep);

  function followFriends(on: boolean): void {
    if (!on) {
      stopFriends?.();
      stopFriends = undefined;
      return;
    }
    stopFriends ??= from.guard.every("the friends' activity", FRIENDS_MS, () => {
      const moved = from.friends();
      if (moved.length > 0) from.friendsMoved(moved);
    });
  }

  return {
    /** The fields the shelves on show read, in place of the ones before. */
    fieldsInUse(given: readonly string[]): void {
      fields = new Set(given);
      if (reads(fields, DETAILS)) details.start();
      else details.end();
      if (reads(fields, ACHIEVEMENTS)) achievements.start();
      else achievements.end();
      followFriends(reads(fields, FRIENDS));
    },
    /** What the client told of an app's achievements. */
    achievements(appId: number): Partial<LibraryApp> {
      const known = achieved.get(appId);
      if (!known || known.total === 0) return {};
      return {
        achievementsUnlocked: known.unlocked,
        achievementPercent: (known.unlocked / known.total) * 100,
      };
    },
    stop(): void {
      details.end();
      achievements.end();
      followFriends(false);
    },
  };
}
