// The tab's entry in the lists the client builds for its strip: one object for the whole
// installation, right after the performance tab, with nothing else of a list moved or changed.
import { createElement, Fragment, type ReactNode, useLayoutEffect } from "react";
import { tried } from "../../client/values";
import { isObject, memberOf } from "../shape";
import { checkDraw } from "./guard";
import { listsIn } from "./locate";
import { type Badge, type Entry, reportOnce, type Tab, type TabList, within } from "./state";

/** The tab's key, the same in every start: the client remembers the last tab by key. */
export const OWN_KEY = 4127;
const LOCATION = "quick-access-menu";
// The mark on an entry of this line's, read by its other copies.
const ROLE = Symbol.for("deck-shelves/own-tab");
const LISTS_KEPT = 16;

// The icon, which also counts the draws that committed with it.
function markOf(tab: Tab) {
  return function OwnTabMark(): ReactNode {
    useLayoutEffect(() => {
      tab.marks += 1;
      return () => {
        tab.marks = Math.max(0, tab.marks - 1);
      };
    }, []);
    return tab.o.icon;
  };
}

/** Built outside the client's renders, so they hold nothing of one. */
export function prepareElements(tab: Tab): void {
  tab.elements = { tab: createElement(markOf(tab)), title: createElement(Fragment) };
}

// The client draws no header above the panel: the panel draws its own title row.
function built(tab: Tab): Entry {
  const entry: Entry = {
    key: OWN_KEY,
    tab: tab.elements?.tab,
    title: tab.elements?.title,
    strTitle: tab.o.title(),
    panel: tab.o.panel(),
    vrLocation: LOCATION,
  };
  Object.defineProperty(entry, ROLE, { value: tab.badge });
  return entry;
}

function entryOf(tab: Tab): Entry | undefined {
  if (tab.entry || tab.panelFailed) return tab.entry;
  tab.entry = within(tab, "building the entry", () => built(tab));
  tab.panelFailed = tab.entry === undefined;
  return tab.entry;
}

const isBadge = (value: unknown): value is Badge =>
  typeof memberOf(value, "since") === "number" && typeof memberOf(value, "stepDown") === "function";

/** The copy of this line that put an entry, if one did. */
export function badgeOf(entry: unknown): Badge | undefined {
  const badge = tried(() => (isObject(entry) ? Reflect.get(entry, ROLE) : undefined));
  return isBadge(badge) ? badge : undefined;
}

const isDue = (tab: Tab) => tab.phase === "working" && tab.active && !tab.panelFailed;

// A newer copy drew its entry: this one steps down after the render.
function superseded(tab: Tab, list: TabList): boolean {
  if (tab.superseded) return true;
  if (!list.some((item) => (badgeOf(item)?.since ?? 0) > tab.badge.since)) return false;
  tab.superseded = true;
  queueMicrotask(() => tab.badge.stepDown());
  return true;
}

// The client's root already chose its tab from a list with the entry: it stays there until the
// next opening.
const heldBack = (tab: Tab, list: TabList, others: TabList) =>
  tab.entry && list.includes(tab.entry) ? list : others;

const keyOf = (item: unknown) => memberOf(item, "key");

function withEntry(tab: Tab, others: TabList): TabList {
  const entry = entryOf(tab);
  if (!entry) return others;
  if (others.some((item) => keyOf(item) === entry.key)) {
    reportOnce(tab, "key-taken", "warn", "another tab uses its key");
    return others;
  }
  const perf = others.findIndex((item) => keyOf(item) === tab.perfKey);
  const out = others.slice();
  out.splice(perf < 0 ? out.length : perf + 1, 0, entry);
  return out;
}

// Every entry of this line's leaves the list: the last copy installed puts its own.
function desired(tab: Tab, list: TabList): TabList {
  if (superseded(tab, list)) return list.filter((item) => item !== tab.entry);
  const others = list.filter((item) => !badgeOf(item));
  return isDue(tab) ? withEntry(tab, others) : heldBack(tab, list, others);
}

const sameItems = (a: TabList, b: TabList) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

// In place: the client draws the list it built. A list that refuses is put back as it was.
function replaced(list: TabList, items: TabList): void {
  const before = list.slice();
  try {
    list.splice(0, list.length, ...items);
  } catch (error) {
    tried(() => list.splice(0, list.length, ...before));
    throw error;
  }
}

function rememberList(tab: Tab, list: TabList): void {
  tab.lists = tab.lists.filter((ref) => ![undefined, list].includes(ref.deref()));
  tab.lists.push(new WeakRef(list));
  if (tab.lists.length > LISTS_KEPT) tab.lists.shift();
}

function reconcile(tab: Tab, list: TabList): boolean {
  const want = desired(tab, list);
  const holds = tab.entry !== undefined && want.includes(tab.entry);
  if (!sameItems(list, want)) replaced(list, want);
  if (holds) rememberList(tab, list);
  return holds;
}

function removedFrom(list: TabList, entry: Entry | undefined): void {
  const kept = list.filter((item) => item !== entry);
  if (kept.length !== list.length) list.splice(0, list.length, ...kept);
}

/** Takes the entry out of every list that held it, with no render. */
export function removeOwnEntries(tab: Tab): void {
  for (const ref of tab.lists) {
    const list = ref.deref();
    if (list) tried(() => removedFrom(list, tab.entry));
  }
  tab.lists = [];
}

/** What a render of the root gave: its lists get the entry where it is due. */
export function adaptRootOutput(tab: Tab, out: unknown): void {
  const holding = listsIn(out).filter((list) => reconcile(tab, list));
  if (holding.length > 0) checkDraw(tab, holding);
}
