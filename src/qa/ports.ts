// The bindings a development build on QA flags runs over: the user's settings and records are read
// and never written, so what changes during the session stays in memory.
import {
  BackendError,
  type BackendPort,
  type EnvironmentPort,
  type RecentsPort,
  type RecentsStatus,
} from "@deck-shelves/core";
import { qaDocument } from "./document";
import type { QaFlags } from "./flags";

// What the backend answers without changing anything; every other method is refused.
const READS = new Set([
  "core_version",
  "data_protocol",
  "data_sizes",
  "default_folder",
  "earlier_import_marker",
  "earlier_settings",
  "hardware_info",
  "inspect_full_backup",
  "list_backups",
  "list_folder",
  "log_line",
  "pictures_folder",
  "plugin_name",
  "plugin_version",
  "read_image",
  "read_json_file",
  "read_tab_settings",
  "request",
  "system_info",
  "was_settings_recovered",
]);

const isRead = (method: string) => READS.has(method) || method.startsWith("get_");

const refused: BackendPort["call"] = async (method) => {
  throw new BackendError("failed", `${method} is not called on fixture data`);
};

/** The backend with the settings read through the flags and every write refused. */
export function qaBackend(port: BackendPort, flags: QaFlags): BackendPort {
  const answers: Readonly<Record<string, BackendPort["call"]>> = {
    get_settings: async (method, args) => qaDocument(await port.call(method, args), flags),
    // History and backups stay in memory: the data files read as off.
    data_status: async () => ({ on: false, reason: "fixture" }),
  };
  const call: BackendPort["call"] = async (method, args) => {
    const answer = answers[method] ?? (isRead(method) ? port.call : refused);
    return answer(method, args);
  };
  return { ...port, call };
}

// The settings cache would show the user's own shelves before the read that the flags change.
const SKIPPED = ["deckshelves:settings-cache-v1", "deckshelves:settings-last-save-ok"];

function memoryStorage(seed: Iterable<[string, string]>): Storage {
  const items = new Map(seed);
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  };
}

function seedOf(storage: Storage | undefined): [string, string][] {
  const keys = Array.from({ length: storage?.length ?? 0 }, (_, i) => storage?.key(i));
  const kept = keys.filter((key): key is string => !!key && !SKIPPED.includes(key));
  return kept.flatMap((key) => {
    const value = storage?.getItem(key);
    return typeof value === "string" ? [[key, value] as [string, string]] : [];
  });
}

const fresh = (flags: QaFlags) => flags.FRESH_INSTALL !== undefined || flags.FORCE_FIRST_RUN !== undefined;

let shared: Storage | undefined;

/** The renderer's storage copied into memory once, empty on a fresh install or a first run; every
 *  binding gets the same copy. */
export function qaStorage(flags: QaFlags, real: () => Storage | undefined): Storage {
  shared ??= memoryStorage(fresh(flags) ? [] : seedOf(real()));
  return shared;
}

const FAILED: RecentsStatus = { kind: "failed", detail: "a development build made it fail" };

/** A recents row that never provides, and says it failed. */
export function failingRecents(port: RecentsPort): RecentsPort {
  const heard = new Set<(status: RecentsStatus) => void>();
  return {
    ...port,
    provide: () => {
      queueMicrotask(() => {
        for (const listener of heard) listener(FAILED);
      });
      return () => {};
    },
    statuses: (listener) => {
      heard.add(listener);
      return () => heard.delete(listener);
    },
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// The Rewind's release day of the current year: 22, 23 or 24 December.
function releaseDay(now: number): number {
  const year = new Date(now).getUTCFullYear();
  return Date.UTC(year, 11, 22 + (year % 3), 12);
}

const dayOf = (value: string, now: number) =>
  DAY.test(value) ? Date.parse(`${value}T12:00:00Z`) : releaseDay(now);

/** The clock moved to a day, the Rewind's release day unless the flag names one. */
export function movedClock(environment: EnvironmentPort, value: string): EnvironmentPort {
  const started = environment.clock.now();
  const offset = dayOf(value, started) - started;
  const now = () => environment.clock.now() + offset;
  return { ...environment, clock: { ...environment.clock, now } };
}

const RELEASE = {
  tag_name: "v99.0.0",
  draft: false,
  prerelease: false,
  html_url: "https://github.com/santojon/Deck-Shelves/releases",
  assets: [],
};

/** A scope whose fetch answers every release check with a 99.0.0 release, off the network. */
export const releasedScope = {
  fetch: async (address: string) => ({
    ok: true,
    json: async () => (address.includes("per_page") ? [RELEASE] : RELEASE),
  }),
};
