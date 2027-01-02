// The games the client gives no achievements of while it gives those of others, as most without any:
// there is nothing to tell of them, and they are asked for ever more seldom.

// One asked for again sooner than this tells nothing new, as the client may still be starting.
const APART_MS = 60_000;
const FIRST_REST_MS = 12 * 60_000;
const REST_GROWTH = 8;
const LONGEST_REST_MS = 6 * 3_600_000;

const restAfter = (times: number) =>
  Math.min(LONGEST_REST_MS, FIRST_REST_MS * REST_GROWTH ** (times - 1));

interface Asked {
  /** What tells of the game being played, as it was then. */
  readonly played: number | undefined;
  readonly at: number;
  /** How many games had been answered by then. */
  readonly answers: number;
  /** How many times it was asked for again in vain, others answered in between. */
  readonly times: number;
}

export function unansweredGames() {
  const games = new Map<number, Asked>();
  let answers = 0;

  // A game played since starts again.
  const lastOf = (appId: number, played: number | undefined) => {
    const one = games.get(appId);
    return one?.played === played ? one : undefined;
  };

  return {
    /** A game is asked for. It counts as in vain until it is answered. */
    asked(appId: number, played: number | undefined): void {
      const at = performance.now();
      const last = lastOf(appId, played);
      if (last && at - last.at < APART_MS) return;
      const times = last ? last.times + Number(answers > last.answers) : 0;
      games.set(appId, { played, at, answers, times });
    },
    /** A game was answered: with some achievements, it tells that the client is there. */
    answered(appId: number, hasSome: boolean): void {
      games.delete(appId);
      if (hasSome) answers += 1;
    },
    /** Whether there is nothing to tell of the game, nor is it to be asked for yet. */
    rests(appId: number, played: number | undefined): boolean {
      const one = lastOf(appId, played);
      if (!one || one.times === 0) return false;
      return performance.now() - one.at < restAfter(one.times);
    },
    /** Something of the game changed. */
    forget: (appId: number) => void games.delete(appId),
    clear: () => games.clear(),
  };
}
