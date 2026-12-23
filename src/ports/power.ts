// When the edition's own polls may run: not while a game runs, the system sleeps or the plugin's
// page is dark. A poll held runs at once when let go if its time came meanwhile; one that fails is
// logged once, and once more when it works again.
import type { AppEvent, AppEventsPort, Logger } from "@deck-shelves/core";
import type { MainWindow, RunningApp } from "@open-gaming-tools/steam";
import type { Client } from "../client/client";
import { listeners } from "../client/notices";

export interface PowerGuard {
  /** Whether a game runs: the client lists one, and its start was heard or it ran before. */
  gameRunning(): boolean;
  /** Whether a poll may run now. */
  clear(): boolean;
  /** Hears the guard clear or hold. */
  subscribe(listener: () => void): () => void;
  /** Runs `run` every `ms` while clear; the answer stops it. */
  every(name: string, ms: number, run: () => unknown): () => void;
  /** Reads the client again, for a change it sent no notice of. */
  check(): void;
  stop(): void;
}

interface Poll {
  readonly name: string;
  readonly ms: number;
  readonly run: () => unknown;
  /** When it last ran, or was set going. */
  last: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  failing: boolean;
}

interface Guard {
  /** The controller interface's window, heard by the guard alone. */
  readonly main: MainWindow;
  readonly running: () => readonly RunningApp[];
  readonly log: Logger;
  readonly told: ReturnType<typeof listeners<void>>;
  readonly polls: Set<Poll>;
  /** The apps whose start was heard and whose stop was not. */
  readonly started: Set<number>;
  /** The client listed a running app when the guard began, and no stop was heard since. */
  inherited: boolean;
  asleep: boolean;
  wasClear: boolean;
  /** The window whose router's moves are heard, and what stops hearing it. */
  view: Window | undefined;
  unroute: () => void;
}

const gameRunning = (g: Guard) => g.running().length > 0 && (g.started.size > 0 || g.inherited);

const clear = (g: Guard) => !g.asleep && !gameRunning(g);

function stopTimer(p: Poll): void {
  clearTimeout(p.timer);
  p.timer = undefined;
}

function failed(g: Guard, p: Poll, error: unknown): void {
  if (p.failing) return;
  p.failing = true;
  g.log.warn(`${p.name} failed`, { error: String(error) });
}

function worked(g: Guard, p: Poll): void {
  if (!p.failing) return;
  p.failing = false;
  g.log.info(`${p.name} works again`);
}

async function runOnce(g: Guard, p: Poll): Promise<void> {
  try {
    await p.run();
    worked(g, p);
  } catch (error) {
    failed(g, p, error);
  }
}

function arm(g: Guard, p: Poll): void {
  stopTimer(p);
  if (!g.polls.has(p) || !g.wasClear) return;
  const wait = Math.max(0, p.last + p.ms - Date.now());
  p.timer = setTimeout(() => tick(g, p), wait);
}

function tick(g: Guard, p: Poll): void {
  p.timer = undefined;
  settle(g);
  if (!g.wasClear) return;
  p.last = Date.now();
  arm(g, p);
  void runOnce(g, p);
}

// The client may move to a new window, or give the window its router later: the router the window
// has now is the one heard.
function follow(g: Guard): void {
  const view = g.main.report().history ? g.main.view() : undefined;
  if (view === g.view) return;
  g.unroute();
  g.view = view;
  g.unroute = view ? g.main.subscribe(() => settle(g)) : () => {};
}

function settle(g: Guard): void {
  follow(g);
  const now = clear(g);
  if (now === g.wasClear) return;
  g.wasClear = now;
  for (const p of g.polls) arm(g, p);
  g.told.tell();
}

function note(g: Guard, event: AppEvent): void {
  if (event.kind === "suspend" || event.kind === "resume") g.asleep = event.kind === "suspend";
  if (event.appId === undefined) return;
  if (event.kind === "start") g.started.add(event.appId);
  if (event.kind !== "stop") return;
  g.started.delete(event.appId);
  g.inherited = false;
}

export function powerGuard(from: {
  readonly client: Pick<Client, "mainWindow">;
  readonly appEvents: AppEventsPort;
  /** The apps the client lists as running, less the ones whose stop was heard. */
  readonly running: () => readonly RunningApp[];
  readonly log: Logger;
}): PowerGuard {
  const g: Guard = {
    main: from.client.mainWindow(),
    running: from.running,
    log: from.log,
    told: listeners<void>(from.log),
    polls: new Set(),
    started: new Set(),
    inherited: from.running().length > 0,
    asleep: false,
    wasClear: true,
    view: undefined,
    unroute: () => {},
  };
  g.wasClear = clear(g);
  follow(g);
  const unheard = from.appEvents.subscribe((event) => {
    note(g, event);
    settle(g);
  });
  return {
    gameRunning: () => gameRunning(g),
    clear: () => g.wasClear,
    subscribe: (listener) => g.told.add(listener),
    every(name, ms, run) {
      const p: Poll = { name, ms, run, last: Date.now(), timer: undefined, failing: false };
      g.polls.add(p);
      arm(g, p);
      return () => {
        g.polls.delete(p);
        stopTimer(p);
      };
    },
    check: () => settle(g),
    stop() {
      unheard();
      g.unroute();
      for (const p of g.polls) stopTimer(p);
      g.polls.clear();
    },
  };
}
