// The device's readings for the core: what the client tells by itself, read again when it says
// something changed or the system wakes, and what costs a probe only while the core reads it.
import type { AppEventsPort, DeviceReadings, EnvironmentPort, Logger } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { listeners, registered } from "../../client/notices";
import { held } from "../../client/values";
import { mainWindowOf, onMainWindow } from "../../client/windows";
import type { PowerGuard } from "../power";
import { memberOf } from "../shape";
import { costlyReadings, frameRate, withPaired } from "./costly";
import {
  batteryMoved,
  batteryOf,
  type Call,
  externalController,
  externalDisplay,
  identityOf,
  mountedFolders,
  type Part,
  screenOf,
} from "./system";

// The client tells of a dock in a few notices in a row: it is read once they settle.
const SETTLE_MS = 600;
// A backend that was not up at the start is asked again this soon, once.
const RETRY_MS = 30_000;
const PAD = "vgp_onbuttondown";
const POINTER = ["pointerdown", "pointermove"];

export interface DeviceSources {
  readonly client: Client;
  readonly call: Call;
  readonly guard: PowerGuard;
  readonly appEvents: AppEventsPort;
  /** The library folders may have changed, as when the device was docked. */
  readonly foldersMoved: () => void;
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function same(a: Part, b: Part): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof Part>;
  return [...keys].every((key) => sameValue(a[key], b[key]));
}

/** The readings kept, and who hears them change. */
function kept(log: Logger, first: Part) {
  const heard = listeners<void>(log);
  let now = held(first);
  return {
    current: () => now,
    /** Takes in a part; a change is told unless `quietly`. */
    merge(part: Part, quietly = false): void {
      const next = held({ ...now, ...part });
      if (same(now, next)) return;
      now = next;
      if (!quietly) heard.tell();
    },
    subscribe: heard.add,
  };
}

type Read = () => Promise<void>;

/** Backend readings: each one logged when it fails; at the start, those that failed once more. */
function backendReads(log: Logger) {
  let retry: ReturnType<typeof setTimeout> | undefined;
  const attempt = async (read: Read) => {
    try {
      await read();
      return undefined;
    } catch (error) {
      log.warn("a reading of the device failed", { error: String(error) });
      return read;
    }
  };
  const run = async (reads: readonly Read[], again: boolean) => {
    const failed = (await Promise.all(reads.map(attempt))).filter((read) => read !== undefined);
    if (again && failed.length > 0) retry = setTimeout(() => void run(failed, false), RETRY_MS);
  };
  return {
    start: (reads: readonly Read[]) => void run(reads, true),
    once: (reads: readonly Read[]) => void run(reads, false),
    stop: () => clearTimeout(retry),
  };
}

/** The member, and what stops it following the client. `networkUp` is not read: the client tells
 *  of no network state through what is read here, so the member answers it as unknown. */
export function deviceReadings(from: DeviceSources, log: Logger) {
  const { client, call, guard } = from;
  const store = kept(log, { inputMode: "gamepad", gameRunning: guard.gameRunning() });
  const merge = (part: Part) => store.merge(part);
  const costly = costlyReadings({
    call,
    frames: () => frameRate(mainWindowOf(client)?.view),
    guard,
    merge,
    log,
  });
  const display = async () => merge({ ...screenOf(client), ...(await externalDisplay(call)) });
  const folders = async () => merge(await mountedFolders(call));
  const identity = async () => merge(await identityOf(client, call, log));
  const controllers = () => merge(externalController(client));
  const reads = backendReads(log);

  // Neither a dock nor a controller made while the system slept sends a notice.
  const changed = () => {
    controllers();
    reads.once([display, folders]);
    from.foldersMoved();
  };
  let settle: ReturnType<typeof setTimeout> | undefined;
  const docked = () => {
    clearTimeout(settle);
    settle = setTimeout(changed, SETTLE_MS);
  };
  const battery = (notice: unknown) => {
    const part = batteryOf(notice);
    store.merge(part, !batteryMoved(store.current(), part));
  };
  // The input mode is the device of the last input, the pad's or a pointer's.
  const lastInput = onMainWindow(client, [PAD, ...POINTER], (event) => moded(event.type), log);
  const moded = (type: string) => {
    const mode = type === PAD ? "gamepad" : "pointer";
    if (store.current().inputMode !== mode) merge({ inputMode: mode });
  };
  const system = memberOf(client.steam, "System");
  const input = memberOf(client.steam, "Input");
  const stops = [
    registered(log, system, "RegisterForBatteryStateChanges", battery),
    registered(log, memberOf(system, "DisplayManager"), "RegisterForStateChanges", docked),
    registered(log, input, "RegisterForUnboundControllerListChanges", controllers),
    registered(log, input, "RegisterForActiveControllerChanges", controllers),
    guard.subscribe(() => merge({ gameRunning: guard.gameRunning() })),
    from.appEvents.subscribe((event) => {
      if (event.kind === "resume") changed();
    }),
    () => clearTimeout(settle),
    lastInput.stop,
    costly.stop,
    reads.stop,
  ];
  controllers();
  lastInput.follow();
  reads.start([identity, display, folders]);

  const member: NonNullable<EnvironmentPort["device"]> = {
    read: (): DeviceReadings => withPaired(store.current(), costly.ask),
    subscribe: store.subscribe,
    fieldsInUse: costly.want,
  };
  return {
    member,
    /** The client may draw its controller interface in a new window. */
    follow: lastInput.follow,
    stop() {
      for (const stop of stops) stop();
    },
  };
}
