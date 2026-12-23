// The plugin's own tab in the strip of the client's Quick Access menu: the panel the loader's menu
// shows, in a tab of its own, while the user's option is on and this copy holds the tab.
import type { Logger } from "@deck-shelves/core";
import type { CoreStart } from "@deck-shelves/core/integrations";
import {
  type ClientPlaces,
  createQuickAccessTab,
  type QuickAccessTab,
  type QuickAccessTabState,
} from "@open-gaming-tools/steam";
import type { ReactNode } from "react";

type Store = NonNullable<CoreStart["features"]>["store"];

/** The key the tab had in 3.4: the client reopens the menu on the tab it knows by this key. */
export const OWN_KEY = 4127;
const ID = "deck-shelves";
// Below QuickLayer's own tab, which takes 10.
const ORDER = 20;

// The activation counts the settings file a start reads, never the stand-in defaults or a local
// copy older than the file; without the file after 10 s, the local copy counts.
const FILE_LATE_MS = 10_000;

/** Whether the user wants the tab: known once the plugin's settings are, and every change. */
export interface Activation {
  /** On now; off while not known. */
  on(): boolean;
  /** Tells the listener once the activation is known, at once when it is, and after changes. */
  subscribe(listener: () => void): () => void;
}

export interface OwnTabOptions {
  /** The tab's accessible name. */
  readonly title: () => string;
  readonly icon: ReactNode;
  /** Builds the panel the tab shows; called once, when the tab first shows. */
  readonly panel: () => ReactNode;
  readonly activation: Activation;
  readonly places: ClientPlaces;
  readonly log: Logger;
  /** Makes the tab over the places; the package's tab by default. */
  readonly make?: (places: ClientPlaces) => QuickAccessTab;
}

const packageTab = (places: ClientPlaces) =>
  createQuickAccessTab({ places, id: ID, key: OWN_KEY, order: ORDER });

const SAID: Readonly<Record<QuickAccessTabState, [level: "info" | "warn", message: string]>> = {
  shown: ["info", "shown"],
  "not-found": ["info", "the menu's panel is not up yet; the tab shows when it is"],
  "key-taken": ["warn", "another entry holds its key"],
  "newer-copy": ["info", "a newer copy shows it"],
  off: ["info", "off"],
};

/** Shows the tab while the activation is on, and takes it off when it goes off; each state the tab
 *  comes to is logged once. The answer takes it off for good. */
export function installOwnTab(o: OwnTabOptions): () => void {
  const tab = (o.make ?? packageTab)(o.places);
  let shown = false;
  let panel: ReactNode;
  const said = new Set<QuickAccessTabState>();
  const say = (state: QuickAccessTabState) => {
    if (said.has(state)) return;
    said.add(state);
    const [level, message] = SAID[state];
    o.log[level](`Quick Access tab: ${message}`);
  };
  const show = () => {
    panel ??= o.panel();
    say(tab.show({ icon: o.icon, label: o.title(), panel }));
  };
  const follow = () => {
    if (o.activation.on() === shown) return;
    shown = !shown;
    if (shown) show();
    else tab.remove();
  };
  const stops = [tab.subscribe(say), o.activation.subscribe(follow)];
  return () => {
    for (const stop of stops) stop();
    tab.remove();
  };
}

/** The user's option, as the core's settings hold it. */
export function settingActivation(store: Store): Activation {
  return {
    on: () => store.current()?.ownQamTabEnabled === true,
    subscribe(listener) {
      let late = false;
      const known = () => store.fileRead() || (late && store.current() !== undefined);
      const report = () => {
        if (known()) listener();
      };
      const stops = [store.subscribe(report), store.onFileRead(report)];
      const timer = setTimeout(() => {
        late = true;
        report();
      }, FILE_LATE_MS);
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
