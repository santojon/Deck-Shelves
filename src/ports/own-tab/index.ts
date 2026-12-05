// The plugin's own tab in the strip of the client's Quick Access menu: the panel the loader's menu
// shows, one step away, while the user's option is on and this copy holds the tab. It stays
// through every list the client builds, and comes out leaving the client as it found it.
import type { CoreStart } from "@deck-shelves/core/integrations";
import { tried } from "../../client/values";
import { disarm, emptyRecord } from "./guard";
import { restoreClient } from "./patch";
import { cancelTimer, listen } from "./start";
import { type Activation, type Badge, type OwnTabOptions, reportOnce, type Tab } from "./state";

export type { Activation, OwnTabOptions, Reach } from "./state";

type Store = NonNullable<CoreStart["features"]>["store"];

// The activation counts the settings file a start reads, never the stand-in defaults or a local
// copy older than the file; without the file after 10 s, the local copy counts.
const FILE_WAIT_MS = 10_000;

function stepDown(tab: Tab): void {
  if (!tab.live) return;
  tab.live = false;
  tab.phase = "stopped";
  cancelTimer(tab);
  restoreClient(tab);
  reportOnce(tab, "stepped-down", "info", "a newer copy took over");
}

function created(o: OwnTabOptions): Tab {
  const badge: Badge = Object.freeze({
    since: performance.now(),
    stepDown: () => void tried(() => stepDown(tab)),
  });
  const tab: Tab = {
    o,
    badge,
    live: true,
    removed: false,
    known: false,
    active: false,
    phase: "waiting",
    startedAt: 0,
    attempts: 0,
    panelFailed: false,
    undo: [],
    hosts: [],
    lists: [],
    made: new WeakMap(),
    mine: new WeakSet(),
    superseded: false,
    armed: false,
    marks: 0,
    firstDraw: false,
    record: emptyRecord(),
    reported: new Set(),
    errors: 0,
  };
  return tab;
}

function uninstall(tab: Tab): void {
  if (tab.removed) return;
  tab.removed = true;
  const working = tab.phase === "working";
  tab.live = false;
  tab.phase = "stopped";
  cancelTimer(tab);
  tried(() => tab.unsubscribe?.());
  tab.unsubscribe = undefined;
  restoreClient(tab);
  disarm(tab);
  if (working) reportOnce(tab, "uninstalled", "info", "removed");
}

/** Installs the tab: nothing of the client's is touched before the activation is known and on,
 *  and never during this call. The answer uninstalls it, and may run more than once. */
export function installOwnTab(o: OwnTabOptions): () => void {
  const tab = created(o);
  listen(tab);
  return () => void tried(() => uninstall(tab));
}

/** The user's option, as the core's settings hold it. */
export function settingActivation(store: Store): Activation {
  return {
    on: () => store.current()?.ownQamTabEnabled === true,
    subscribe(listener) {
      let waited = false;
      const known = () => store.fileRead() || (waited && store.current() !== undefined);
      const report = () => {
        if (known()) listener();
      };
      const stops = [store.subscribe(report), store.onFileRead(report)];
      const timer = setTimeout(() => {
        waited = true;
        report();
      }, FILE_WAIT_MS);
      store.readFile();
      return () => {
        clearTimeout(timer);
        for (const stop of stops) stop();
      };
    },
  };
}

interface Held {
  uninstall?: () => void;
}

function follow(held: Held, holds: boolean, install: () => () => void): void {
  if (holds === (held.uninstall !== undefined)) return;
  if (holds) held.uninstall = install();
  else end(held);
}

function end(held: Held): void {
  const uninstall = held.uninstall;
  held.uninstall = undefined;
  uninstall?.();
}

/** Installs the tab while the started copy holds it, following the user's option; the answer
 *  takes it out. */
export function ownTabWhileHeld(
  start: CoreStart,
  install: (activation: Activation) => () => void,
): () => void {
  const store = start.features?.store;
  if (!store) return () => {};
  const activation = settingActivation(store);
  const held: Held = {};
  const check = () => follow(held, start.copies.holds("ownTab"), () => install(activation));
  const stop = start.copies.subscribe(check);
  check();
  return () => {
    stop();
    end(held);
  };
}
