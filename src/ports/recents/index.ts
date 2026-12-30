// The recents row filled with a shelf: the slot this copy holds while the core wants the row, the
// row patch in place from the start, the live provision whose content it draws, and the row given
// back when the provision ends. A copy of the 3.4 line that has the row keeps it.
import type {
  Logger,
  RecentsDenial,
  RecentsPort,
  RecentsProvider,
  RecentsStatus,
} from "@deck-shelves/core";
import type { CoreStart } from "@deck-shelves/core/integrations";
import { listeners } from "../../client/notices";
import { isObject, memberOf } from "../shape";
import { crashTrap } from "./crashes";
import {
  installRowPatch,
  type RowContent,
  type RowPatch,
  type RowReport,
  type RowSources,
  rowPatchPossible,
} from "./row";

// The 3.4 line keeps one record of the row for all its copies in the session, and the copy that
// has the row is its owner. The record is only read.
const EARLIER_ROW = "__ds_recentsRow";
// Not-found reports one after another that turn the row off; an applied one starts the count again.
const MISSES = 10;

export interface RecentsSources {
  /** The loader's router hook. */
  readonly routerHook: unknown;
  /** The loader's UI library, whose helper that wraps a component serves where the edition's own
   *  does not. */
  readonly library: unknown;
  /** The client's global object. */
  readonly scope: object;
}

/** One provision, from `provide` to the call that ends it. */
interface Live {
  readonly provider: RecentsProvider;
  applied: boolean;
  misses: number;
  /** Failed or taken: the row shows the client's games until the core ends the provision. */
  over: boolean;
  stopTrap: () => void;
}

type Heard<T> = ReturnType<typeof listeners<T>>;

interface State {
  readonly row: RowSources;
  readonly statuses: Heard<RecentsStatus>;
  readonly holders: Heard<void>;
  possible: boolean | undefined;
  held: boolean;
  /** The patch stays in place without a provision, for a Home the client draws early. */
  armed: boolean;
  patch: RowPatch | undefined;
  live: Live | undefined;
}

const earlierHolds = (state: State) =>
  isObject(memberOf(memberOf(state.row.scope, EARLIER_ROW), "owner"));

// A render reports from inside the client's own drawing: the core hears it right after, and only
// while that provision lives.
function tell(state: State, at: Live, status: RecentsStatus): void {
  queueMicrotask(() => {
    if (state.live === at) state.statuses.tell(status);
  });
}

function over(state: State, at: Live, status: RecentsStatus): void {
  if (at.over) return;
  at.over = true;
  tell(state, at, status);
}

// Only while the row shows the content do the client's crashes count against it.
function applied(state: State, at: Live): void {
  at.misses = 0;
  if (at.applied) return;
  at.applied = true;
  at.stopTrap = crashTrap(state.row.scope, (detail) => over(state, at, { kind: "failed", detail }));
  tell(state, at, { kind: "applied" });
}

// An error turns the row off at once, a row not found only the tenth time running.
function missed(state: State, at: Live, report: RowReport & { readonly detail: string }): void {
  at.misses += 1;
  if (report.kind === "error" || at.misses === MISSES)
    over(state, at, { kind: "failed", detail: report.detail });
}

function reported(state: State, report: RowReport): void {
  const at = state.live;
  if (!at || at.over) return;
  if (report.kind === "applied") applied(state, at);
  else missed(state, at, report);
}

function content(state: State): RowContent | undefined {
  const at = state.live;
  if (!at || at.over) return undefined;
  if (!earlierHolds(state)) return at.provider.content();
  over(state, at, { kind: "taken" });
  queueMicrotask(() => state.holders.tell());
  return undefined;
}

function rowPatch(state: State): RowPatch | undefined {
  state.patch ??= installRowPatch(state.row, {
    content: () => content(state),
    focused: (appId) => state.live?.provider.onTileFocus(appId),
    report: (report) => reported(state, report),
  });
  return state.patch;
}

// The row shows the client's games again once nothing provides.
function end(state: State, at: Live): void {
  if (state.live !== at) return;
  state.live = undefined;
  at.stopTrap();
  state.patch?.render();
}

function takeOff(state: State): void {
  if (state.live) end(state, state.live);
  state.patch?.uninstall();
  state.patch = undefined;
}

// The patch stays while the slot or the arming keeps it.
function settle(state: State): void {
  if (!state.held && !state.armed) takeOff(state);
}

function arm(state: State, on: boolean): void {
  state.armed = on;
  if (on) rowPatch(state);
  else settle(state);
}

function hold(state: State, held: boolean): void {
  if (state.held === held) return;
  state.held = held;
  state.holders.tell();
}

function claim(state: State): true | RecentsDenial {
  state.possible ??= rowPatchPossible(state.row);
  if (!state.possible) return "unavailable";
  if (earlierHolds(state)) return "taken";
  hold(state, true);
  return true;
}

function release(state: State): void {
  if (!state.held) return;
  state.held = false;
  if (state.live) end(state, state.live);
  settle(state);
  state.holders.tell();
}

function provide(state: State, provider: RecentsProvider): ReturnType<RecentsPort["provide"]> {
  if (!state.held || earlierHolds(state)) return "taken";
  if (!rowPatch(state)) return "unavailable";
  if (state.live) end(state, state.live);
  const at: Live = { provider, applied: false, misses: 0, over: false, stopTrap: () => {} };
  state.live = at;
  return () => end(state, at);
}

function holderOf(state: State) {
  if (earlierHolds(state)) return "other";
  return state.held ? "self" : "none";
}

/** The port, and what takes the patch off the client. */
export function recentsPort(from: RecentsSources, log: Logger) {
  const state: State = {
    row: {
      routerHook: from.routerHook,
      lentWrap: () => memberOf(from.library, "afterPatch"),
      scope: from.scope,
    },
    statuses: listeners<RecentsStatus>(log),
    holders: listeners<void>(log),
    possible: undefined,
    held: false,
    armed: false,
    patch: undefined,
    live: undefined,
  };
  const port: RecentsPort = {
    claim: () => claim(state),
    holder: {
      current: () => holderOf(state),
      subscribe: (listener) => state.holders.add(listener),
      release: () => release(state),
    },
    provide: (provider) => provide(state, provider),
    statuses: (listener) => state.statuses.add(listener),
    requestRender: () => !!state.live && !state.live.over && state.patch?.render() === true,
  };
  return {
    port,
    /** Puts the patch in place, pass-through until a provision, or takes it off. */
    arm: (on: boolean) => arm(state, on),
    stop() {
      state.held = false;
      state.armed = false;
      takeOff(state);
    },
  };
}

/**
 * Keeps the patch in place from the start, while this copy holds the recents row and Safe Mode is
 * off: a route patch added once the Home is on screen reaches it only when the Home is drawn again.
 * The answer takes it off.
 */
export function armedWhileHeld(start: CoreStart, arm: (on: boolean) => void): () => void {
  const safeMode = start.features?.safeMode;
  if (!safeMode) return () => {};
  let following = true;
  const follow = () => {
    if (following) arm(start.copies.holds("recents") && !safeMode.current());
  };
  const stops = [start.copies.subscribe(follow), safeMode.subscribe(follow)];
  void safeMode.ready.then(follow, follow);
  return () => {
    following = false;
    for (const stop of stops) stop();
    arm(false);
  };
}
