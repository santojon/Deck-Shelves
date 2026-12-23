// @vitest-environment jsdom
import type { AppEvent, AppEventsPort } from "@deck-shelves/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf } from "../../client/client";
import { powerGuard } from "../../ports/power";
import { quietLog } from "./fake-loader";

/** The client's windows with its list of running apps, and its notices of apps and sleep. */
function place(running: number[] = []) {
  const listeners = new Set<(event: AppEvent) => void>();
  const moves = new Set<() => void>();
  const router = {
    location: { pathname: "/library/home" },
    listen(listener: () => void) {
      moves.add(listener);
      return () => moves.delete(listener);
    },
  };
  const windows = {
    RunningApps: running.map((appid) => ({ appid })),
    WindowStore: {
      GamepadUIMainWindowInstance: {
        BrowserWindow: { document: document.implementation.createHTMLDocument("main") },
        m_history: router,
      },
    },
  };
  const appEvents: AppEventsPort = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const send = (kind: AppEvent["kind"], appId?: number) => {
    for (const listener of [...listeners]) listener({ kind, at: Date.now(), appId });
  };
  return {
    client: clientOf({ SteamUIStore: windows }),
    appEvents,
    windows,
    send,
    /** The game starts: the client lists it and says so. */
    start(appId: number) {
      windows.RunningApps = [{ appid: appId }];
      send("start", appId);
    },
    stop(appId: number) {
      windows.RunningApps = [];
      send("stop", appId);
    },
    /** The client moves its router, which it tells whoever listens. */
    move: () => {
      for (const listener of [...moves]) listener();
    },
    listening: () => listeners.size + moves.size,
  };
}

const guarded = (at = place(), log = quietLog) => ({
  at,
  guard: powerGuard({
    client: at.client,
    appEvents: at.appEvents,
    running: () => at.windows.RunningApps.map(({ appid }) => ({ appId: appid })),
    log,
  }),
});

describe("the edition's power guard", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs a poll at its pace while nothing holds it", () => {
    const { guard } = guarded();
    const run = vi.fn();
    guard.every("a poll", 1_000, run);
    vi.advanceTimersByTime(999);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2_001);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("holds every poll while a game runs and runs a late one at once when it stops", () => {
    const { at, guard } = guarded();
    const run = vi.fn();
    guard.every("a poll", 1_000, run);
    at.start(10);
    expect(guard.gameRunning()).toBe(true);
    expect(guard.clear()).toBe(false);
    vi.advanceTimersByTime(5_000);
    expect(run).not.toHaveBeenCalled();
    at.stop(10);
    expect(guard.clear()).toBe(true);
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("holds the polls while the system sleeps", () => {
    const { at, guard } = guarded();
    const run = vi.fn();
    guard.every("a poll", 1_000, run);
    at.send("suspend");
    vi.advanceTimersByTime(3_000);
    expect(run).not.toHaveBeenCalled();
    at.send("resume");
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("tells who listens each time it holds and lets go, once", () => {
    const { at, guard } = guarded();
    const heard = vi.fn();
    guard.subscribe(heard);
    at.start(10);
    at.send("suspend");
    at.send("resume");
    at.stop(10);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("counts a game the client listed before it began, until that game stops", () => {
    const at = place([10]);
    const { guard } = guarded(at);
    expect(guard.gameRunning()).toBe(true);
    at.stop(10);
    expect(guard.gameRunning()).toBe(false);
  });

  it("does not count a game that ran before it once its stop was heard, though still listed", () => {
    const at = place([10]);
    const { guard } = guarded(at);
    at.send("stop", 10);
    expect(guard.gameRunning()).toBe(false);
  });

  it("does not count an app the client lists without a start it heard", () => {
    const { at, guard } = guarded();
    at.windows.RunningApps = [{ appid: 30 }];
    expect(guard.gameRunning()).toBe(false);
  });

  it("finds the game gone when the client lists none and only its router moved", () => {
    const { at, guard } = guarded();
    const run = vi.fn();
    guard.every("a poll", 1_000, run);
    at.start(10);
    at.windows.RunningApps = [];
    at.move();
    expect(guard.clear()).toBe(true);
    vi.advanceTimersByTime(1_000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("hears the router of a window the client made anew, and no longer the old one's", () => {
    const { at, guard } = guarded();
    const told = vi.fn();
    guard.subscribe(told);
    const moves = new Set<() => void>();
    at.windows.WindowStore.GamepadUIMainWindowInstance = {
      BrowserWindow: { document: document.implementation.createHTMLDocument("again") },
      m_history: {
        location: { pathname: "/library/home" },
        listen(listener: () => void) {
          moves.add(listener);
          return () => moves.delete(listener);
        },
      },
    };
    guard.check();
    expect(moves.size).toBe(1);
    expect(at.listening()).toBe(1);
    at.start(10);
    at.windows.RunningApps = [];
    for (const move of [...moves]) move();
    expect(guard.clear()).toBe(true);
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("hears the router the window is given after the guard began", () => {
    const at = place();
    const main: Record<string, unknown> = at.windows.WindowStore.GamepadUIMainWindowInstance;
    const router = main.m_history;
    delete main.m_history;
    const { guard } = guarded(at);
    expect(at.listening()).toBe(1);
    main.m_history = router;
    guard.check();
    expect(at.listening()).toBe(2);
  });

  it("logs a poll that fails once, and once more when it works again", async () => {
    const log = { ...quietLog, warn: vi.fn(), info: vi.fn() };
    const { guard } = guarded(place(), log);
    let fails = true;
    guard.every("a poll", 1_000, () => {
      if (fails) throw new Error("no answer");
    });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn).toHaveBeenCalledWith("a poll failed", { error: "Error: no answer" });
    fails = false;
    await vi.advanceTimersByTimeAsync(2_000);
    expect(log.info).toHaveBeenCalledTimes(1);
  });

  it("stops a poll by its answer and every poll and notice by its stop", () => {
    const { at, guard } = guarded();
    const run = vi.fn();
    const other = vi.fn();
    const stop = guard.every("a poll", 1_000, run);
    guard.every("another", 1_000, other);
    stop();
    vi.advanceTimersByTime(1_000);
    expect(run).not.toHaveBeenCalled();
    expect(other).toHaveBeenCalledTimes(1);
    guard.stop();
    vi.advanceTimersByTime(5_000);
    expect(other).toHaveBeenCalledTimes(1);
    expect(at.listening()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
