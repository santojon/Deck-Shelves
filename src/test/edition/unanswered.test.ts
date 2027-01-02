import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { unansweredGames } from "../../ports/unanswered";

const MINUTE = 60_000;

describe("the games never answered", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const NEVER = 2;

  /** Asks for the game this long after the last time, another answered before or not. */
  function asking(games = unansweredGames()) {
    return {
      games,
      after(ms: number, isThere = true) {
        vi.advanceTimersByTime(ms);
        if (isThere) games.answered(1, true);
        games.asked(NEVER, undefined);
      },
      rests: () => games.rests(NEVER, undefined),
    };
  }

  it("rest from the second time, a minute after the first, each time for longer but never for good", () => {
    const at = asking();
    at.after(0);
    at.after(30_000);
    expect(at.rests()).toBe(false);
    for (const minutes of [12, 96, 360, 360, 360]) {
      at.after(90 * MINUTE);
      vi.advanceTimersByTime(minutes * MINUTE - 1);
      expect(at.rests()).toBe(true);
      vi.advanceTimersByTime(1);
      expect(at.rests()).toBe(false);
    }
  });

  it("do not while none is answered or only games without any are", () => {
    const at = asking();
    for (let turn = 0; turn < 10; turn += 1) at.after(5 * MINUTE, false);
    at.games.answered(3, false);
    at.after(5 * MINUTE, false);
    expect(at.rests()).toBe(false);
  });

  it("do no more once the game is played, something of it changes or it is answered", () => {
    const at = asking();
    for (const change of [at.games.forget, at.games.clear, () => at.games.answered(NEVER, true)]) {
      at.after(0);
      at.after(2 * MINUTE);
      expect(at.rests()).toBe(true);
      expect(at.games.rests(NEVER, 5)).toBe(false);
      change(NEVER);
      expect(at.rests()).toBe(false);
    }
  });
});
