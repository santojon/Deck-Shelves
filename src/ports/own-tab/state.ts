// The own tab's installation: what it was given, what it holds of the client's, and its reports.
import type { Logger } from "@deck-shelves/core";
import type { ReactNode } from "react";

/** Whether the user wants the tab: known once the plugin's settings are, and every change. */
export interface Activation {
  /** On now; off while not known. */
  on(): boolean;
  /** Tells the listener once the activation is known, at once when it is, and after changes. */
  subscribe(listener: () => void): () => void;
}

/** Where the tab reaches the client. */
export interface Reach {
  /** The page of the client's controller interface, whose tree holds the Quick Access menu. */
  page(): Document | undefined;
  /** The loader's library: the last way to the client's live table of tab keys. */
  readonly library: unknown;
  /** The client's global object, which outlives a reload of the plugin. */
  readonly scope: object;
  /** Storage that survives a client restart, for the crash guard. */
  readonly storage: Pick<Storage, "getItem" | "setItem"> | undefined;
}

export interface OwnTabOptions {
  /** The tab's accessible name. */
  readonly title: () => string;
  readonly icon: ReactNode;
  /** Builds the panel the tab shows; called once, when the tab is first due. */
  readonly panel: () => ReactNode;
  readonly activation: Activation;
  readonly reach: Reach;
  readonly log: Logger;
}

export type Phase = "waiting" | "quiet" | "paused" | "starting" | "working" | "stopped";
export type Fn = (...args: unknown[]) => unknown;
export type TabList = unknown[];
export type Entry = Record<string | symbol, unknown> & { key: number };

/** What another copy of this line reads off an entry of this one's. */
export interface Badge {
  readonly since: number;
  stepDown(): void;
}

/** n failures in a row; p when the pause began; d the session drawing an unconfirmed list; o the
 *  activation went off while paused; k the count a completed draw cleared in this session. */
export interface GuardRecord {
  n: number;
  p: number;
  d: string;
  o: number;
  k: number;
}

export interface Tab {
  readonly o: OwnTabOptions;
  readonly badge: Badge;
  live: boolean;
  removed: boolean;
  known: boolean;
  active: boolean;
  phase: Phase;
  unsubscribe?: () => void;
  cancelTimer?: () => void;
  startedAt: number;
  attempts: number;
  perfKey?: number;
  entry?: Entry;
  panelFailed: boolean;
  elements?: { readonly tab: unknown; readonly title: unknown };
  /** What puts back each value of the client's the tab changed. */
  readonly undo: (() => void)[];
  /** The view records whose subtree may hold this copy's wrappers. */
  readonly hosts: WeakRef<object>[];
  /** The lists that held the entry, to take it out without a render. */
  lists: WeakRef<TabList>[];
  /** This copy's wrapper of each function, so a render meets the same one each time. */
  readonly made: WeakMap<Fn, Fn>;
  readonly mine: WeakSet<Fn>;
  superseded: boolean;
  armed: boolean;
  marks: number;
  firstDraw: boolean;
  record: GuardRecord;
  readonly reported: Set<string>;
  errors: number;
}

// At most this many lines of errors in a start; the normal reports are each once.
const ERROR_LINES = 3;

export function reportOnce(tab: Tab, id: string, level: "info" | "warn", message: string): void {
  if (tab.reported.has(id)) return;
  tab.reported.add(id);
  tab.o.log[level](`Quick Access tab: ${message}`);
}

/** A throw of the tab's own work or of what it was given, logged once per error and place. */
export function reportError(tab: Tab, where: string, error: unknown): void {
  const text = error instanceof Error ? error.message : String(error);
  const id = `error:${where}:${text}`;
  if (tab.errors >= ERROR_LINES || tab.reported.has(id)) return;
  tab.reported.add(id);
  tab.errors += 1;
  tab.o.log.error(`Quick Access tab: ${where} failed`, { error: text });
}

/** Runs a part of the tab's work; a throw is reported and answers undefined. */
export function within<T>(tab: Tab, where: string, run: () => T): T | undefined {
  try {
    return run();
  } catch (error) {
    reportError(tab, where, error);
    return undefined;
  }
}
