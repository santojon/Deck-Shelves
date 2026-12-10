// A stand-in for the power guard that a test holds and lets go, polling on the test's timers.
import type { PowerGuard } from "../../ports/power";

interface Poll {
  readonly ms: number;
  readonly run: () => unknown;
  timer?: ReturnType<typeof setInterval>;
}

export function fakeGuard() {
  const told = new Set<() => void>();
  const polls = new Set<Poll>();
  const state = { running: false };
  const arm = (p: Poll) => {
    clearInterval(p.timer);
    p.timer = state.running ? undefined : setInterval(p.run, p.ms);
  };
  const guard: PowerGuard = {
    gameRunning: () => state.running,
    clear: () => !state.running,
    subscribe(listener) {
      told.add(listener);
      return () => told.delete(listener);
    },
    every(_name, ms, run) {
      const p: Poll = { ms, run };
      polls.add(p);
      arm(p);
      return () => {
        clearInterval(p.timer);
        polls.delete(p);
      };
    },
    check() {},
    stop() {},
  };
  return {
    guard,
    polls,
    /** A game starts, or stops. */
    run(on: boolean) {
      state.running = on;
      for (const p of polls) arm(p);
      for (const listener of [...told]) listener();
    },
  };
}
