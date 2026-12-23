// The plugin's own log file keeps the renderer's warnings and errors, how far each start got, and
// the debug lines while the detailed log is on: the renderer's console does not reach the device's
// journal, and a start that holds the client can still be read from the device's log alone.
import type { BackendPort, HomePort, LibraryPort, LogFields, Logger } from "@deck-shelves/core";

type Call = (method: string, args?: Readonly<Record<string, unknown>>) => Promise<unknown>;
type Line = { level: string; text: string };
type Level = keyof Logger;

// A start writes a dozen lines; a renderer that warns in a loop stops here. Debug lines come only
// while the detailed log is on, and the backend bounds them.
const MOST = 60;

const textOf = (message: string, fields?: LogFields) => {
  if (!fields) return message;
  try {
    return `${message} ${JSON.stringify(fields)}`;
  } catch {
    return message;
  }
};

/** The edition's logger with its lines also in the plugin's log, and the stages.
 *  `log` is for the edition's own lines, which go through the core's log once it is given, so its
 *  debug lines follow the detailed log; `forCore` is what the core's log passes its lines on to. */
export function startLog(base: Logger, clock: () => number = Date.now) {
  const began = clock();
  const waiting: Line[] = [];
  const early: [Level, string, LogFields | undefined][] = [];
  let call: Call | undefined;
  let book: Logger | undefined;
  let passing: Logger | undefined;
  let sent = 0;
  const mirror = (level: Level, message: string, fields?: LogFields) => {
    if (book) book[level](message, fields);
    else if (early.length < MOST) early.push([level, message, fields]);
  };
  const send = (line: Line) => void call?.("log_line", line).catch(() => {});
  const counted = (level: string) => level === "debug" || sent++ < MOST;
  const keep = (level: string, message: string, fields?: LogFields) => {
    if (!counted(level)) return;
    const line = { level, text: textOf(message, fields) };
    if (call) send(line);
    else waiting.push(line);
  };
  const forCore: Logger = {
    debug(message, fields) {
      base.debug(message, fields);
      keep("debug", message, fields);
    },
    info: (message, fields) => base.info(message, fields),
    warn(message, fields) {
      base.warn(message, fields);
      keep("warn", message, fields);
    },
    error(message, fields) {
      base.error(message, fields);
      keep("error", message, fields);
    },
  };
  // Before the core's log, a debug line stays in the console: whether the detailed log is on is not
  // read yet.
  const before = (level: Level, message: string, fields?: LogFields) => {
    if (level === "debug") base.debug(message, fields);
    else forCore[level](message, fields);
    mirror(level, message, fields);
  };
  const mirrored = (level: Level) => (message: string, fields?: LogFields) => {
    if (passing) passing[level](message, fields);
    else before(level, message, fields);
  };
  const log: Logger = {
    debug: mirrored("debug"),
    info: mirrored("info"),
    warn: mirrored("warn"),
    error: mirrored("error"),
  };
  const write = (name: string, at: LogFields) => {
    base.info(`start: ${name}`, at);
    keep("info", `start: ${name}`, at);
    mirror("info", `start: ${name}`, at);
  };
  return {
    log,
    forCore,
    /** A step of the start, with the time since the entry ran. */
    stage(name: string, fields?: LogFields) {
      write(name, { ms: clock() - began, ...fields });
    },
    /** A step timed now and logged once its fields are known; the steps after it do not wait. */
    later(name: string) {
      const ms = clock() - began;
      return (fields?: LogFields) => write(name, { ms, ...fields });
    },
    /** From now on the lines go to the backend, the ones logged before first. */
    through(next: Call) {
      call = next;
      for (const line of waiting.splice(0)) send(line);
    },
    /** From now on the edition's lines go through the core's log: `shown` keeps them in its book,
     *  the ones logged before first, and `through` also passes them on to `forCore`. */
    into(shown: Logger, through: Logger) {
      book = shown;
      passing = through;
      for (const [level, message, fields] of early.splice(0)) shown[level](message, fields);
    },
  };
}

export type StartLog = ReturnType<typeof startLog>;

/** The version the package says, the one the loader and the backend show: a test build is stamped
 *  there, not in the bundle, whose own version stands when the backend does not say. */
export async function packageVersion(backend: BackendPort | undefined, bundled: string): Promise<string> {
  const said = await backend?.call("plugin_version").catch(() => undefined);
  return typeof said === "string" && said ? said : bundled;
}

type Store = NonNullable<Followed["store"]>;

/** Tells the version the package says once the settings file was read: right after the entry the
 *  backend is often not up to say it. */
export function enteredOnceRead(
  store: Store | undefined,
  backend: BackendPort | undefined,
  bundled: string,
  entered: (version: string) => void,
): () => void {
  const tell = () => void packageVersion(backend, bundled).then(entered);
  if (!store) {
    tell();
    return () => {};
  }
  return once(() => store.fileRead(), (heard) => store.onFileRead(heard), tell);
}

/** The Home port, with the core's mount of its area and the area's readiness told as stages. */
export function stagedHome(home: HomePort, stage: StartLog["stage"]): HomePort {
  let mounts = 0;
  return {
    ...home,
    mount(content, failed) {
      mounts += 1;
      stage("the core mounted the Home's area", { mounts });
      const handle = home.mount(content, (detail) => {
        stage("the Home's area failed", { detail });
        failed(detail);
      });
      return {
        ready() {
          stage("the Home's area is ready", { mounts });
          handle.ready();
        },
        remove: () => handle.remove(),
      };
    },
  };
}

interface FollowedSafeMode {
  readonly ready: Promise<void>;
  current(): boolean;
  fromBoots(): boolean;
  marks(): readonly string[];
  subscribe(listener: () => void): () => void;
}

interface Followed {
  readonly store?: { fileRead(): boolean; onFileRead(listener: () => void): () => void };
  readonly library?: LibraryPort;
  readonly safeMode?: FollowedSafeMode;
}

// Runs `told` once: now when `ready` holds, else at the first notice after which it does.
function once(ready: () => boolean, subscribe: (heard: () => void) => () => void, told: () => void) {
  let done = false;
  const tell = () => {
    if (done || !ready()) return;
    done = true;
    told();
  };
  tell();
  return done ? () => {} : subscribe(tell);
}

// What turned Safe Mode on, and the last boots oldest first, as the record had them.
const safeModeFields = (safeMode: FollowedSafeMode) => ({
  from: safeMode.fromBoots() ? "boots" : "place",
  boots: safeMode.marks().join(" "),
});

/** Tells a Safe Mode that keeps the area off the Home once the boots are read, and its leave. */
function followedSafeMode(safeMode: FollowedSafeMode, stage: StartLog["stage"]): () => void {
  let ended = false;
  let stop = () => {};
  void safeMode.ready.then(() => {
    if (ended || !safeMode.current()) return;
    stage("Safe Mode keeps the Home's area off", safeModeFields(safeMode));
    stop = once(
      () => !safeMode.current(),
      (heard) => safeMode.subscribe(heard),
      () => stage("Safe Mode was left, the Home's area mounts"),
    );
  });
  return () => {
    ended = true;
    stop();
  };
}

/** Tells, once each, when the settings file was read, when the library listed its apps and how
 *  Safe Mode stands. */
export function followedStart(
  { store, library, safeMode }: Followed,
  stage: StartLog["stage"],
): () => void {
  const stops = [
    store &&
      once(
        () => store.fileRead(),
        (heard) => store.onFileRead(heard),
        () => stage("the settings were read"),
      ),
    library &&
      once(
        () => library.loaded,
        (heard) => library.subscribe(heard),
        () => stage("the library listed its apps", { apps: library.apps().length }),
      ),
    safeMode && followedSafeMode(safeMode, stage),
  ];
  return () => {
    for (const stop of stops) stop?.();
  };
}
