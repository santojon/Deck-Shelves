// The client's record of the plugin's copies: each keeps its dispose there under the loader's key,
// of this line or the 3.4 one, since the loader does not always dismount a copy it replaces. The
// 3.4 line marks no entry of its own and leaves it in place after a dispose.
import type { CopyState, Logger } from "@deck-shelves/core";
import { textOf, tried } from "../client/values";
import { guarded, isObject, memberOf, methodOf } from "./shape";

const INSTANCES = "__DECK_SHELVES_INSTANCES__";
const LOADER_KEY = "decky";
// This line's entries carry it, so a later copy never takes them for the 3.4 line's.
const LINE = "core";

// A 3.4 copy's entry has a dispose and no mark; one this copy disposed is gone.
const isEarlier = (entry: unknown, gone: WeakSet<object>) =>
  isObject(entry) && !gone.has(entry) && typeof entry.dispose === "function" && entry.line !== LINE;

const earlierState = (entry: unknown): CopyState => ({
  edition: "",
  version: textOf(memberOf(entry, "version")) ?? "",
  acts: true,
  line: "earlier",
  state: "active",
});

/** The record as one copy reads and writes it; `scope` is the client's global object. */
export function instanceRecord(scope: object) {
  const gone = new WeakSet<object>();
  const record = () => memberOf(scope, INSTANCES);
  let kept: { dispose: () => void; line: string; version: string } | undefined;
  let said: string | undefined;
  return {
    /** Runs the dispose of the copy recorded under the loader's key, whichever line it is of. */
    disposeEarlier(log: Logger): void {
      const entry = memberOf(record(), LOADER_KEY);
      if (isObject(entry)) gone.add(entry);
      guarded(log, "the copy loaded before did not dispose", () => methodOf(entry, "dispose")?.());
    },

    /** Records this copy's dispose under the loader's key, in place of the copy before. */
    keep(dispose: () => void, version: string): void {
      kept = { dispose, line: LINE, version: said ?? version };
      const found = record();
      if (isObject(found)) Reflect.set(found, LOADER_KEY, kept);
      else Reflect.set(scope, INSTANCES, { [LOADER_KEY]: kept });
    },

    /** The version the package says, a test build's included, once the backend tells it. */
    refine(version: string): void {
      said = version;
      if (kept) kept.version = version;
    },

    /** The running copies of the 3.4 line, under any place's key, as the core lists copies. */
    earlier(): CopyState[] {
      const found = record();
      const entries = isObject(found) ? (tried(() => Object.values(found)) ?? []) : [];
      return entries.filter((entry) => isEarlier(entry, gone)).map(earlierState);
    },
  };
}

export type InstanceRecord = ReturnType<typeof instanceRecord>;
