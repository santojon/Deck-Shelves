// What the library takes from the plugin's backend, which reads it from the disk: the library
// folders with the apps installed in each, and the tags of the shortcuts.
import type { LibraryFolder } from "@deck-shelves/core";
import { itemsOf, textOf } from "../../client/values";
import type { PowerGuard } from "../power";
import { isObject, memberOf } from "../shape";

type Call = (method: string, args?: Readonly<Record<string, unknown>>) => Promise<unknown>;

/** A library folder as the backend lists it. */
export interface Folder extends LibraryFolder {
  /** A memory card in the device's own slot. */
  readonly card: boolean;
  /** The name came from the client or the volume, not from the folder's path. */
  readonly named: boolean;
  /** Where it is on the device. */
  readonly path?: string;
}

export interface Placement {
  readonly folders: readonly Folder[];
  /** The folder of each installed app, by app id. */
  readonly of: Readonly<Record<string, unknown>>;
}

export const NOWHERE: Placement = { folders: [], of: {} };

const KINDS = ["internal", "external", "network"] as const;

function folderOf(entry: unknown): Folder | undefined {
  const id = textOf(memberOf(entry, "id"));
  if (id === undefined) return undefined;
  const kind = KINDS.find((known) => known === memberOf(entry, "category")) ?? "external";
  return {
    id,
    name: textOf(memberOf(entry, "label")) ?? id,
    kind,
    mounted: memberOf(entry, "mounted") === true,
    card: memberOf(entry, "sdCard") === true,
    named: memberOf(entry, "named") !== false,
    path: textOf(memberOf(entry, "path")),
  };
}

/** The folders and where each app sits; none when the backend cannot read them. */
export async function placement(call: Call): Promise<Placement> {
  const answer = await call("get_library_locations");
  const folders = itemsOf(memberOf(answer, "libraries")).flatMap((entry) => folderOf(entry) ?? []);
  const of = memberOf(answer, "appLibrary");
  return { folders, of: isObject(of) ? of : {} };
}

/**
 * The tags the tools that add shortcuts gave each one, by app id. An answer without them is a
 * read that failed, so whoever keeps the last answer keeps it.
 */
export async function shortcutTags(call: Call, account: string | undefined) {
  const answer = await call("get_shortcut_tags", account === undefined ? {} : { steamid: account });
  const tags = memberOf(answer, "tags");
  if (memberOf(answer, "ok") !== true || !isObject(tags)) throw new Error("no tags were read");
  return tags;
}

// A backend that was not up yet is asked again this soon, then only as often as an answer is.
const RETRY_MS = 30_000;

/**
 * An answer of the backend kept for `ms`, `first` until it answers: once older, the next read asks
 * again, and `changed` is told when the answer differs. One that failed is asked for again with no
 * read, while the `guard` is clear. `renew` asks at once, or once what was asked is answered.
 */
export function kept<T>(
  ask: () => Promise<T>,
  ms: number,
  changed: () => void,
  first: T,
  guard?: Pick<PowerGuard, "every">,
) {
  let value = first;
  let text = JSON.stringify(first);
  let next = Number.NEGATIVE_INFINITY;
  let failures = 0;
  let asking = false;
  let renewed = false;
  let stopped = false;
  let stopRetry: (() => void) | undefined;
  const refresh = async () => {
    const answer = await ask();
    failures = 0;
    const now = JSON.stringify(answer);
    if (now === text) return;
    value = answer;
    text = now;
    changed();
  };
  // A second failure in a row waits the whole `ms`, as an answer would.
  const failed = () => {
    failures += 1;
    if (failures === 1) next = Date.now() + RETRY_MS;
    if (!stopped) stopRetry = guard?.every("the library's backend", next - Date.now(), renew);
  };
  const ended = () => {
    asking = false;
    if (renewed) renew();
  };
  const current = (): T => {
    if (asking || stopped || Date.now() < next) return value;
    stopRetry?.();
    asking = true;
    renewed = false;
    next = Date.now() + ms;
    void refresh().catch(failed).then(ended);
    return value;
  };
  const renew = () => {
    renewed = asking;
    next = Number.NEGATIVE_INFINITY;
    current();
  };
  const stop = () => {
    stopped = true;
    stopRetry?.();
  };
  return Object.assign(current, { renew, stop });
}
