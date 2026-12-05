// The crash guard. An entry that broke the client's strip could take its whole interface down at
// every opening, so a client session whose last draw of the entry did not complete counts as a
// failure; after two in a row the tab pauses until the user turns it off and on, or for 12 hours.
import { numberOf, textOf, tried } from "../../client/values";
import { memberOf } from "../shape";
import { type GuardRecord, reportOnce, type Tab, type TabList, within } from "./state";

const FAILURES = 2;
export const PAUSE_HOURS = 12;
const PAUSE_MS = PAUSE_HOURS * 3_600_000;
// Kept on the device, out of the plugin's settings, so profiles and sync never carry it.
const KEY = "deckshelves:own-tab-guard";
// On the client's global object: it lasts the client session, through reloads of the plugin.
const SESSION = "__DECK_SHELVES_OWN_TAB_SESSION__";

export const emptyRecord = (): GuardRecord => ({ n: 0, p: 0, d: "", o: 0, k: 0 });

const sessionOf = (tab: Tab): string | undefined => textOf(memberOf(tab.o.reach.scope, SESSION));

function ensureSession(tab: Tab): string {
  const made = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  if (!sessionOf(tab)) tried(() => Reflect.set(tab.o.reach.scope, SESSION, made));
  return sessionOf(tab) ?? made;
}

// Storage that cannot be read counts as no failures.
function readRecord(tab: Tab): GuardRecord {
  const raw = tried(() => tab.o.reach.storage?.getItem(KEY));
  const parsed: unknown = raw ? tried(() => JSON.parse(raw)) : undefined;
  const count = (field: string) => numberOf(memberOf(parsed, field)) ?? 0;
  const d = textOf(memberOf(parsed, "d")) ?? "";
  return { n: count("n"), p: count("p"), d, o: count("o"), k: count("k") };
}

const saveRecord = (tab: Tab, record: GuardRecord) =>
  void tried(() => tab.o.reach.storage?.setItem(KEY, JSON.stringify(record)));

export const writeRecord = (tab: Tab) => saveRecord(tab, tab.record);

export function endPause(record: GuardRecord): void {
  record.n = FAILURES - 1;
  record.p = 0;
  record.o = 0;
  record.k = 0;
}

// A session whose last draw failed continues the count its completed draws had cleared.
function countLastSession(record: GuardRecord, session: string): void {
  if (record.d && record.d !== session) record.n = Math.max(record.n, record.k) + 1;
  record.d = "";
  record.k = 0;
}

function pauseEnds(record: GuardRecord, on: boolean): boolean {
  const age = Date.now() - record.p;
  return age < 0 || age >= PAUSE_MS || (on && record.o > 0);
}

function paused(record: GuardRecord, on: boolean): boolean {
  if (record.n < FAILURES) return false;
  record.p ||= Date.now();
  if (!pauseEnds(record, on)) return true;
  endPause(record);
  return false;
}

/** Counts the last session and says whether the tab pauses in this start. */
export function evaluateGuard(tab: Tab, on: boolean): boolean {
  const record = readRecord(tab);
  countLastSession(record, ensureSession(tab));
  const pausing = paused(record, on);
  if (pausing && !on) record.o = 1;
  tab.record = record;
  writeRecord(tab);
  return pausing;
}

function arm(tab: Tab): boolean {
  const session = sessionOf(tab);
  if (!session) return false;
  if (tab.record.d !== session) {
    tab.record.d = session;
    writeRecord(tab);
  }
  tab.armed = true;
  return true;
}

/** A stop during a draw, or before its confirmation, takes back this session's mark. */
export function disarm(tab: Tab): void {
  if (!tab.armed) return;
  tab.armed = false;
  const session = sessionOf(tab);
  const stored = readRecord(tab);
  if (!session || stored.d !== session) return;
  stored.d = "";
  saveRecord(tab, stored);
}

function cleared(tab: Tab): void {
  const record = tab.record;
  if (!record.n && !record.d) return;
  if (record.n) record.k = record.n;
  record.n = 0;
  record.d = "";
  writeRecord(tab);
}

function settleDraw(tab: Tab): void {
  tab.armed = false;
  cleared(tab);
  if (tab.firstDraw) return;
  tab.firstDraw = true;
  reportOnce(tab, "first-draw", "info", "first draw completed");
}

// Runs once the render has committed: a draw that failed has unmounted the tab's mark by then.
function confirmDraw(tab: Tab): void {
  if (tab.live && tab.marks > 0) within(tab, "the draw record", () => settleDraw(tab));
}

/** Every render that draws the entry is checked once it commits: a later draw can fail as well. */
export function checkDraw(tab: Tab, lists: readonly TabList[]): void {
  if (lists.length === 0 || !arm(tab)) return;
  queueMicrotask(() => confirmDraw(tab));
}
