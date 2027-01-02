// What is read of a shortcut can change right after the library came, in one go or more: it counts
// once it tells some from the others and repeats, or after the longest time, as all of them may be
// installed on this device.
import type { Client } from "../../client/client";
import { copiesOf, onlyElsewhere, SHORTCUT } from "./app";

const EVERY_MS = 500;
const REPEATED_MS = 1_000;
const LONGEST_MS = 4_000;
// A change is told at once until this long after the library came.
const EARLY_MS = 10_000;

const NONE = "[]";

/** What the client says of each shortcut, by its copy on this device. */
type Said = readonly (boolean | undefined)[];

function shortcutsIn(apps: Client["apps"]): number[] {
  const shortcuts = apps.overviews(["type"]).filter((app) => app.type === SHORTCUT);
  return shortcuts.map((app) => app.appId);
}

/**
 * Reads what the client says now. One that only other devices have is left out, as it is known not
 * to be here. A library without a shortcut is looked through again only once it lists more or less.
 */
export function saidBy(apps: Client["apps"]): () => Said {
  let without = -1;
  return () => {
    const { listed } = apps.report();
    if (listed === without) return [];
    const ids = shortcutsIn(apps);
    if (ids.length === 0) without = listed;
    return ids
      .map((id) => copiesOf(apps.overview(id, ["copies", "remoteCopies"]) ?? {}))
      .filter((copies) => !onlyElsewhere(copies))
      .map(({ local }) => local?.installed);
  };
}

/** `told` hears that what the client says counts from now on, and each change that comes early. */
export function settling(reader: () => () => Said, told: () => void) {
  let read: () => Said = () => [];
  let known = false;
  let last = NONE;
  let began = 0;
  /** When the first shortcuts came, which may be after the library. */
  let came = Number.POSITIVE_INFINITY;
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const moved = (said: Said, now: number) => {
    const text = JSON.stringify(said);
    if (text === last) return false;
    last = text;
    since = now;
    came = Math.min(came, now);
    return true;
  };
  const settled = (said: Said, now: number) =>
    now - came >= LONGEST_MS || (said.includes(false) && now - since >= REPEATED_MS);
  const due = (said: Said, now: number) => {
    const change = moved(said, now);
    return known ? change : settled(said, now);
  };
  // Without a shortcut by then, there was nothing to settle.
  const over = (now: number) => {
    if (now - began < EARLY_MS) return false;
    known ||= came > now;
    return known;
  };
  const look = () => {
    const now = performance.now();
    const said = read();
    const news = due(said, now);
    known ||= news;
    if (!over(now)) timer = setTimeout(look, EVERY_MS);
    if (news) told();
  };
  const stop = () => clearTimeout(timer);
  return {
    known: () => known,
    /** The library came, or came again as another account's. */
    start(): void {
      stop();
      read = reader();
      known = false;
      last = NONE;
      came = Number.POSITIVE_INFINITY;
      began = performance.now();
      look();
    },
    stop,
  };
}
