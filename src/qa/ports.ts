// The bindings a development build on QA flags runs over: the user's settings and records are read
// and never written, so what changes during the session stays in memory.
import {
  BackendError,
  type BackendPort,
  type ControllerButton,
  type EnvironmentPort,
  type HomeOverlayOptions,
  type HomePort,
  type InputEvent,
  type InputPort,
  type LibraryApp,
  type LibraryPort,
  type RecentsPort,
  type RecentsStatus,
} from "@deck-shelves/core";
import { createElement, Fragment, type ReactNode } from "react";
import { qaDocument, SHOWCASE_IDLE_S } from "./document";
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
    // Pictures are offered as on the device, and saving one answers that nothing was saved.
    save_picture: async () => ({ ok: false }),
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

const COMBINATIONS: Readonly<Record<string, readonly ControllerButton[]>> = {
  search: ["L1", "R1"],
  nav: ["L1", "L1"],
};

/** How often the combination is pressed again until the Home shows the overlay. */
export const PRESSED_EVERY_MS = 700;

const presses = (name: ControllerButton): InputEvent[] => [
  { device: "controller", button: -1, name, pressed: true },
  { device: "controller", button: -1, name, pressed: false },
];

type Opening = { input: InputPort; home: HomePort };

/** The input with the combination that opens `overlay` pressed as soon as the Home listens, again
 *  until the Home shows it, and again once it closes, as on leaving the Home. */
export function pressedUntilShown(ports: Opening, overlay: string, timers: EnvironmentPort["timers"]): Opening {
  const buttons = COMBINATIONS[overlay];
  if (!buttons) return ports;
  const heard = new Set<(event: InputEvent) => void>();
  const events = buttons.flatMap(presses);
  const tell = (event: InputEvent) => {
    for (const listener of [...heard]) listener(event);
  };
  let open = false;
  let pending = false;
  const again = (ms: number) => {
    if (pending || open) return;
    pending = true;
    timers.set(ms, press);
  };
  function press() {
    pending = false;
    if (open) return;
    events.forEach(tell);
    again(PRESSED_EVERY_MS);
  }
  const subscribe: InputPort["subscribe"] = (listener) => {
    heard.add(listener);
    const stop = ports.input.subscribe(listener);
    again(0);
    return () => {
      heard.delete(listener);
      stop();
    };
  };
  const gone = () => {
    open = false;
    again(PRESSED_EVERY_MS);
  };
  const reopening = (options: HomeOverlayOptions): HomeOverlayOptions => ({
    ...options,
    closed(reason) {
      gone();
      options.closed?.(reason);
    },
  });
  // The Home also closes it on its own, as when it unmounts, without telling `closed`.
  const shown: HomePort["overlay"] = (options) => {
    const made = ports.home.overlay?.(reopening(options));
    if (!made) return made;
    open = true;
    return {
      close(focus) {
        gone();
        made.close(focus);
      },
    };
  };
  return { input: { ...ports.input, subscribe }, home: { ...ports.home, overlay: shown } };
}

const FAILED: RecentsStatus = { kind: "failed", detail: "a development build made it fail" };

/** The library with no play time and no last play on any app, so no game counts as played. */
export function playlessLibrary(port: LibraryPort): LibraryPort {
  const playless = (app: LibraryApp) => ({ ...app, playtimeMinutes: undefined, lastPlayed: undefined });
  // The same list back while the library has not changed, as screens compare lists by identity.
  let listed: readonly LibraryApp[] | undefined;
  let shown: readonly LibraryApp[] = [];
  const apps = () => {
    const now = port.apps();
    if (now !== listed) [listed, shown] = [now, now.map(playless)];
    return shown;
  };
  const get = (target: LibraryPort, key: string | symbol) => (key === "apps" ? apps : Reflect.get(target, key));
  return new Proxy(port, { get });
}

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

// The Rewind's release day of the current year: 15 to 23 December.
function releaseDay(now: number): number {
  const year = new Date(now).getUTCFullYear();
  return Date.UTC(year, 11, 15 + ((5 * year + 7) % 9), 12);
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

/** The plugin's language held at `locale`, whatever the client's is. */
export const heldLocale = (environment: EnvironmentPort, locale: string): EnvironmentPort => ({
  ...environment,
  locale: { current: () => locale, subscribe: () => () => {} },
});

/** The showcase's idle, which the overlay flag sets, cut to a second. */
export function quickShowcase(environment: EnvironmentPort): EnvironmentPort {
  const set: EnvironmentPort["timers"]["set"] = (ms, task) =>
    environment.timers.set(ms === SHOWCASE_IDLE_S * 1000 ? 1_000 : ms, task);
  return { ...environment, timers: { ...environment.timers, set } };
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

/** The Home with a style of its own beside what the area draws. */
export const styledHome = (home: HomePort, css: string): HomePort => ({
  ...home,
  mount: (content, failed) =>
    home.mount(
      () =>
        createElement(Fragment, null, createElement("style", null, css), content() as ReactNode),
      failed,
    ),
});
