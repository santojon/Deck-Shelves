// The apps whose achievements the client did not read, which may last a while.
import type { AppAchievementsRead } from "@open-gaming-tools/steam";
import { unansweredGames } from "../unanswered";

// How long each of a game's first misses stands. Just short of when the core asks again, so that
// gets through, and another widget asking close by shares the answer.
const FIRST_KEPT_MS = [4_000, 9_000, 19_000, 39_000];
// How long a later one does, and any of a shortcut, which may never have them read.
const KEPT_MS = 60_000;

interface Ask {
  readonly told: Promise<AppAchievementsRead>;
  readonly times: number;
  /** When it was asked, then when it was answered. */
  at: number;
}

// A clock set back says nothing of how long it was.
function stands({ at }: Ask, keptMs: number): boolean {
  const passed = Date.now() - at;
  return passed >= 0 && passed < keptMs;
}

/** An app not asked for now, as the client keeps giving nothing of it. */
interface Resting {
  readonly state: "resting";
}

const RESTING: Resting = { state: "resting" };

/**
 * Reads through `read`, and answers with an app's last miss while it stands. One the client keeps
 * giving nothing of rests: that is not to say it has none.
 */
export function unreadApps(
  read: (appId: number) => Promise<AppAchievementsRead>,
  isShortcut: (appId: number) => boolean,
  playedOf: (appId: number) => number | undefined,
) {
  const asks = new Map<number, Ask>();
  const unanswered = unansweredGames();
  const keptMs = (appId: number, { times }: Ask) =>
    (isShortcut(appId) ? undefined : FIRST_KEPT_MS[times - 1]) ?? KEPT_MS;

  async function readOne(appId: number): Promise<AppAchievementsRead> {
    const told = await read(appId);
    if (told.state !== "unread") unanswered.answered(appId, told.state === "read");
    return told;
  }

  async function ask(appId: number, times: number): Promise<AppAchievementsRead> {
    unanswered.asked(appId, playedOf(appId));
    const mine: Ask = { told: readOne(appId), times, at: Date.now() };
    asks.set(appId, mine);
    const told = await mine.told;
    mine.at = Date.now();
    if (told.state !== "unread" && asks.get(appId) === mine) asks.delete(appId);
    return told;
  }

  const standing = (appId: number) => {
    const last = asks.get(appId);
    return last && stands(last, keptMs(appId, last)) ? last : undefined;
  };

  const rests = (appId: number) => unanswered.rests(appId, playedOf(appId));

  const lastOrNew = (appId: number) =>
    standing(appId)?.told ?? ask(appId, (asks.get(appId)?.times ?? 0) + 1);

  return {
    async of(appId: number): Promise<AppAchievementsRead | Resting> {
      if (rests(appId)) return RESTING;
      const told = await lastOrNew(appId);
      return told.state === "unread" && rests(appId) ? RESTING : told;
    },
    /** An achievement was unlocked, in this game where it is known. */
    unlocked(appId?: number): void {
      asks.clear();
      if (appId === undefined) unanswered.clear();
      else unanswered.forget(appId);
    },
    clear(): void {
      asks.clear();
      unanswered.clear();
    },
  };
}
