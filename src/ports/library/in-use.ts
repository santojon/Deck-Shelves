// What the client gives of an app only once asked, loaded while a shelf on show reads it, a few at
// a time: the details that name its developers and publishers, and the user's achievements in it;
// and the friends' activity, read again every 90 s. All of it waits while a game runs.
import type { LibraryApp } from "@deck-shelves/core";
import type { AppAchievementsRead } from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { onOtherAccount } from "../account";
import type { PowerGuard } from "../power";

const DETAILS = ["game.developers", "game.publishers"];
const ACHIEVEMENTS = ["game.achievementPercent", "game.achievementsUnlocked"];
const FRIENDS = ["game.friendsPlayingNow", "game.friendsPlayedRecently", "game.friendsTrend"];

const PRIVATE = ["game.private"];
const SCHEDULED = ["game.updateScheduled"];
const UPDATES = ["game.updatePending", ...SCHEDULED];

const DETAILS_AT_ONCE = 30;
const ACHIEVEMENTS_AT_ONCE = 8;
const STEP_MS = 1_000;
// A game the client did not read is asked for again after this, and after eight times as long each
// time, up to the longest: most without achievements are never read, and one that only comes late
// still is.
const UNREAD_MS = 90_000;
const UNREAD_GROWTH = 8;
const LONGEST_UNREAD_MS = 6 * 3_600_000;
// Until another game is read, it waits at least this much: twice as long each time.
const ALONE_GROWTH = 2;
const LONGEST_ALONE_MS = 30 * 60_000;
// A client that read none of the games asked for together is asked for the next two after this, and
// after twice as long each time; at the longest, for one alone.
const SILENT_MS = 8_000;
const SILENT_GROWTH = 2;
const LONGEST_SILENT_MS = 5 * 60_000;
// Its multiples, less their whole part, are spread evenly from 0 to 1.
const SPREAD = 0.618;
// A step the client does not answer in this time is let go.
const STEP_WITHIN_MS = 10_000;
const FRIENDS_MS = 90_000;

interface Achieved {
  readonly unlocked: number;
  readonly total: number;
  /** When the game was last played, as the library told it then. */
  readonly played: number | undefined;
}

/** What the client has not answered with the achievements, nor with none. */
interface Misses {
  readonly times: number;
  /** When to ask again, by the page's own clock. */
  readonly due: number;
}

interface Unread extends Misses {
  /** When the game was last played, as the library told it then. */
  readonly played: number | undefined;
  /** How many games had been read by then. */
  readonly answers: number;
  /** How many of the misses came after another game was read. */
  readonly others: number;
  /** When to ask again while no other game is read. */
  readonly alone: number;
}

export interface InUseSources {
  readonly client: Client;
  readonly guard: PowerGuard;
  /** The apps the library lists now. */
  readonly apps: () => readonly LibraryApp[];
  /** These apps changed in what the client keeps. */
  readonly loaded: (apps: readonly number[]) => void;
  /** What these apps had is another account's. */
  readonly forgotten: (apps: readonly number[]) => void;
  /** The friends' activity read again; the answer names the apps it changed for. */
  readonly friends: () => readonly number[];
  /** These apps' friends changed. */
  readonly friendsMoved: (apps: readonly number[]) => void;
  readonly moreAsked: () => void;
  readonly scheduledMoved: () => void;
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

function countsOf(told: AppAchievementsRead, played: number | undefined): Achieved {
  const list = told.state === "read" ? told.achievements : [];
  return { unlocked: list.filter((one) => one.achieved).length, total: list.length, played };
}

// What stands for no silence at all.
const NOT_SILENT: Misses = { times: 0, due: 0 };

// How long after so many misses in a row to ask again.
const unreadWait = (times: number) =>
  Math.min(LONGEST_UNREAD_MS, UNREAD_MS * UNREAD_GROWTH ** (times - 1));
const aloneWait = (times: number) =>
  Math.min(LONGEST_ALONE_MS, UNREAD_MS * ALONE_GROWTH ** (times - 1));
const silentWait = (times: number) =>
  Math.min(LONGEST_SILENT_MS, SILENT_MS * SILENT_GROWTH ** (times - 1));

const sameCounts = (a: Achieved | undefined, b: Achieved) =>
  a?.unlocked === b.unlocked && a.total === b.total;

/**
 * The work of one kind, held while a game runs. Each step answers in how long the next one comes,
 * or nothing once there is none left.
 */
function steps(guard: PowerGuard, name: string, step: () => Promise<number | undefined>) {
  let stop: (() => void) | undefined;
  let every = STEP_MS;
  let busy = false;
  const follow = (ms: number) => {
    stop?.();
    every = ms;
    stop = guard.every(name, ms, run);
  };
  const end = () => {
    stop?.();
    stop = undefined;
  };
  const next = (ms: number | undefined) => {
    if (ms === undefined) end();
    else if (ms !== every) follow(ms);
  };
  async function run() {
    if (busy) return;
    busy = true;
    const ms = await step().finally(() => {
      busy = false;
    });
    // Ended meanwhile, it does not go on.
    if (stop) next(ms);
  }
  return {
    // Started again, it looks at once for what came up since.
    start: () => {
      if (!stop || every > STEP_MS) follow(STEP_MS);
    },
    end,
  };
}

export function inUse(from: InUseSources) {
  const asked = new Set<number>();
  const achieved = new Map<number, Achieved>();
  const unread = new Map<number, Unread>();
  // The apps whose achievements came since they were last told, a slow answer's among them.
  let came: number[] = [];
  // The games read with some; one without any may be told of with nothing read.
  let answers = 0;
  let silent = NOT_SILENT;
  // Raised with each account, so an answer for the one before is told apart.
  let account = 0;
  let signedIn: ReturnType<typeof onOtherAccount> | undefined;
  let stopUnlocks: (() => void) | undefined;
  let fields: ReadonlySet<string> = new Set();
  let stopFriends: (() => void) | undefined;
  let stopScheduled: (() => void) | undefined;

  const { apps, appDetails } = from.client;
  const wanted = (app: LibraryApp) => steamGame(app) && !app.developers && !asked.has(app.appId);

  async function detailsStep(): Promise<boolean> {
    const missing = from.apps().filter(wanted);
    const asking = missing.slice(0, DETAILS_AT_ONCE).map((app) => app.appId);
    // A client still starting may not offer the request yet.
    if (!appDetails.report().detailsRequest || asking.length === 0) return false;
    for (const appId of asking) asked.add(appId);
    await within(
      Promise.all(asking.map((appId) => appDetails.requestDetails(appId))),
      STEP_WITHIN_MS,
    );
    from.loaded(asking);
    return missing.length > asking.length;
  }

  // A game played since its achievements were read is read again. Its date is only compared with
  // the one it had then, as the client's clock can be behind it.
  const stale = (app: LibraryApp) => {
    const known = achieved.get(app.appId);
    return !known || app.lastPlayed !== known.played;
  };

  const played = (app: LibraryApp) => steamGame(app) && (app.playtimeMinutes ?? 0) > 0;
  const hasSome = ({ appId }: LibraryApp) => (achieved.get(appId)?.total ?? 0) > 0;
  // A game played since starts again.
  const missesOf = (app: LibraryApp) => {
    const last = unread.get(app.appId);
    return last?.played === app.lastPlayed ? last : undefined;
  };
  const dueOf = (app: LibraryApp) => {
    const last = missesOf(app);
    return (last?.answers === answers ? last.alone : last?.due) ?? 0;
  };

  const longSilent = () => silentWait(silent.times) === LONGEST_SILENT_MS;

  // An answer later than the wait for it counts too, and the games left are asked for at once.
  function heard(): void {
    answers += 1;
    if (silent.times === 0) return;
    silent = NOT_SILENT;
    startAchievements();
  }

  function startAchievements(): void {
    if (!reads(fields, ACHIEVEMENTS)) return;
    signedIn ??= onOtherAccount(from.client.account, forgetAchieved);
    stopUnlocks ??= apps.subscribeUnlocks(unlocked);
    achievements.start();
  }

  // With no game told, the one played is known by its date once it ends.
  function unlocked(appId?: number): void {
    if (appId === undefined) return;
    unread.delete(appId);
    startAchievements();
  }

  function forgetAchieved(): void {
    account += 1;
    const known = [...achieved.keys()];
    achieved.clear();
    unread.clear();
    if (known.length > 0) from.forgotten(known);
    startAchievements();
  }

  function keep(appId: number, counts: Achieved): void {
    if (counts.total > 0) heard();
    if (!sameCounts(achieved.get(appId), counts)) came.push(appId);
    achieved.set(appId, counts);
  }

  function miss(app: LibraryApp): void {
    const last = missesOf(app);
    const times = (last?.times ?? 0) + 1;
    const others = last ? last.others + Number(answers > last.answers) : 1;
    const now = performance.now();
    const due = now + unreadWait(others);
    const alone = Math.max(due, now + aloneWait(times));
    unread.set(app.appId, { times, others, due, alone, answers, played: app.lastPlayed });
  }

  // It stands for a miss until it is read.
  async function readAchievements(app: LibraryApp): Promise<void> {
    const { appId, lastPlayed } = app;
    miss(app);
    const asker = account;
    const told = await apps.achievementsRead(appId);
    if (asker !== account || told.state === "unread") return;
    unread.delete(appId);
    keep(appId, countsOf(told, lastPlayed));
  }

  // The games played with nothing read since, the first to ask for first.
  const toRead = () =>
    from
      .apps()
      .filter((app) => played(app) && stale(app))
      .sort((a, b) => dueOf(a) - dueOf(b));

  function nextRead(): number | undefined {
    const [first] = toRead();
    const now = performance.now();
    return first && Math.max(STEP_MS, silent.due - now, dueOf(first) - now);
  }

  // Games far apart in the library, as those listed together may have none to give.
  function spreadOver(due: readonly LibraryApp[], count: number): readonly LibraryApp[] {
    const fresh = due.filter((app) => dueOf(app) === 0);
    if (fresh.length <= count) return due.slice(0, count);
    const first = Math.floor(((silent.times * SPREAD) % 1) * fresh.length);
    return Array.from(
      { length: count },
      (_, i) => fresh[(first + i * Math.ceil(fresh.length / 2)) % fresh.length],
    ).flatMap((one) => one ?? []);
  }

  // A silent client is asked for a game it read before, if any, beside the next one: that one says
  // whether it is back, and is not the one that did not answer the last time.
  function beside(due: readonly LibraryApp[]): readonly LibraryApp[] {
    const [next] = due;
    const [known] = from
      .apps()
      .filter((app) => hasSome(app) && app !== next)
      .sort((a, b) => dueOf(a) - dueOf(b));
    if (next && known) return [known, next];
    return spreadOver(due, longSilent() ? 1 : 2);
  }

  function toAsk(): readonly LibraryApp[] {
    const now = performance.now();
    if (silent.due > now) return [];
    const due = toRead().filter((app) => dueOf(app) <= now);
    return silent.times > 0 ? beside(due) : due.slice(0, ACHIEVEMENTS_AT_ONCE);
  }

  function missAll(): void {
    const times = silent.times + 1;
    silent = { times, due: performance.now() + silentWait(times) };
  }

  async function readSome(): Promise<void> {
    const asking = toAsk();
    if (asking.length === 0) return;
    const before = answers;
    await within(Promise.all(asking.map(readAchievements)), STEP_WITHIN_MS);
    if (answers === before && asking.some(({ appId }) => unread.has(appId))) missAll();
  }

  async function achievementsStep(): Promise<number | undefined> {
    if (!apps.report().achievements) return undefined;
    await readSome();
    if (came.length > 0) from.loaded(came);
    came = [];
    return nextRead();
  }

  const details = steps(from.guard, "the apps' details", async () =>
    (await detailsStep()) ? STEP_MS : undefined,
  );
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

  function listMore(before: ReadonlySet<string>): void {
    const isNew = (these: readonly string[]) => reads(fields, these) && !reads(before, these);
    if (isNew(PRIVATE) || isNew(SCHEDULED)) from.moreAsked();
  }

  function followScheduled(on: boolean): void {
    if (on) stopScheduled ??= from.client.scheduledUpdates.subscribe(from.scheduledMoved);
    else {
      stopScheduled?.();
      stopScheduled = undefined;
    }
  }

  return {
    /** The fields the shelves on show read, in place of the ones before. */
    fieldsInUse(given: readonly string[]): void {
      const before = fields;
      fields = new Set(given);
      listMore(before);
      followScheduled(reads(fields, UPDATES));
      signedIn?.compare();
      if (reads(fields, DETAILS)) details.start();
      else details.end();
      if (reads(fields, ACHIEVEMENTS)) startAchievements();
      else achievements.end();
      followFriends(reads(fields, FRIENDS));
    },
    readsPrivate: () => reads(fields, PRIVATE),
    readsScheduled: () => reads(fields, SCHEDULED),
    /** What the client told of an app's achievements. */
    achievements(appId: number): Partial<LibraryApp> {
      const known = achieved.get(appId);
      if (!known || known.total === 0) return {};
      return {
        achievementsUnlocked: known.unlocked,
        achievementPercent: (known.unlocked / known.total) * 100,
      };
    },
    /** The library was listed again. */
    listed: startAchievements,
    stop(): void {
      details.end();
      achievements.end();
      signedIn?.stop();
      stopUnlocks?.();
      followFriends(false);
      followScheduled(false);
    },
  };
}
