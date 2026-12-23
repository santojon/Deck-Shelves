// The readings that cost a probe: the performance counters, the frame rate, the Bluetooth devices
// and the headphones. Each is taken while the core's rules or shelves on show read its fields, and
// kept fresh then by one poll that the power guard holds while a game runs.
import type { DeviceReadings, Logger } from "@deck-shelves/core";
import { itemsOf, numberOf, textOf } from "../../client/values";
import { memberOf } from "../shape";
import type { PowerGuard } from "../power";
import type { Call, Part } from "./system";

export type Group = "performance" | "frames" | "bluetooth" | "headphones";

/** The group each costly reading belongs to. */
export const COSTLY: Readonly<Record<string, Group>> = {
  performanceRead: "performance",
  cpuPercent: "performance",
  memoryAvailablePercent: "performance",
  framesPerSecond: "frames",
  bluetoothConnected: "bluetooth",
  bluetoothPaired: "bluetooth",
  headphones: "headphones",
};

const POLL_MS = 30_000;
const FRAMES = 30;
const FRAMES_WITHIN_MS = 2_000;

const supported = (answer: unknown) => memberOf(answer, "supported") === true;

async function counters(call: Call): Promise<Part> {
  const answer = await call("get_perf_snapshot");
  const read = supported(answer);
  return {
    performanceRead: read || undefined,
    cpuPercent: read ? numberOf(memberOf(answer, "cpuPercent")) : undefined,
    memoryAvailablePercent: read ? numberOf(memberOf(answer, "memAvailablePercent")) : undefined,
  };
}

function pairedOf(device: unknown): { address: string; name: string }[] {
  const address = textOf(memberOf(device, "mac"))?.toUpperCase();
  return address ? [{ address, name: textOf(memberOf(device, "name")) ?? address }] : [];
}

async function bluetooth(call: Call): Promise<Part> {
  const answer = await call("get_bluetooth_state");
  if (!supported(answer)) return { bluetoothConnected: undefined, bluetoothPaired: undefined };
  const connected = itemsOf(memberOf(answer, "connected")).flatMap((m) => textOf(m) ?? []);
  return {
    bluetoothConnected: connected.map((address) => address.toUpperCase()),
    bluetoothPaired: itemsOf(memberOf(answer, "paired")).flatMap(pairedOf),
  };
}

async function headphones(call: Call): Promise<Part> {
  const answer = await call("get_audio_state");
  return { headphones: supported(answer) ? memberOf(answer, "headphones") === true : undefined };
}

function median(gaps: readonly number[]): number {
  const sorted = [...gaps].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

type Frames = Pick<Window, "requestAnimationFrame" | "cancelAnimationFrame">;

interface Sampling {
  readonly view: Frames;
  readonly gaps: number[];
  readonly done: (rate?: number) => void;
  last?: number;
  asked: number;
  limit?: ReturnType<typeof setTimeout>;
}

function ended(s: Sampling, rate?: number): void {
  clearTimeout(s.limit);
  s.view.cancelAnimationFrame(s.asked);
  s.done(rate);
}

function drawn(s: Sampling, at: number): void {
  if (s.last !== undefined && at > s.last) s.gaps.push(at - s.last);
  s.last = at;
  if (s.gaps.length >= FRAMES) ended(s, Math.round(1000 / median(s.gaps)));
  else s.asked = s.view.requestAnimationFrame((next) => drawn(s, next));
}

/** The frame rate of a window over a short run of its frames; none when it draws none in time,
 *  as a hidden window does. */
export function frameRate(view: Frames | undefined): Promise<number | undefined> {
  if (!view) return Promise.resolve(undefined);
  return new Promise((done) => {
    const s: Sampling = { view, gaps: [], done, asked: 0 };
    s.limit = setTimeout(() => ended(s), FRAMES_WITHIN_MS);
    s.asked = view.requestAnimationFrame((at) => drawn(s, at));
  });
}

interface Kept {
  /** When it was last read, or set going. */
  at: number;
  busy: boolean;
  failing: boolean;
}

export interface CostlySources {
  readonly call: Call;
  readonly frames: () => Promise<number | undefined>;
  readonly guard: PowerGuard;
  readonly merge: (part: Part) => void;
  readonly log: Logger;
}

// Old enough to read again, while polls may run.
const due = (guard: PowerGuard, k: Kept) => guard.clear() && Date.now() - k.at >= POLL_MS;

function keptFor(kept: Map<Group, Kept>, group: Group): Kept {
  const known = kept.get(group);
  if (known) return known;
  const made: Kept = { at: Number.NEGATIVE_INFINITY, busy: false, failing: false };
  kept.set(group, made);
  return made;
}

const DEVICE = "device.";

/** The groups of the costly readings among the core's fields in use. */
function groupsOf(fields: readonly string[]): Set<Group> {
  const groups = fields.map((field): Group | undefined =>
    field.startsWith(DEVICE) ? COSTLY[field.slice(DEVICE.length)] : undefined,
  );
  return new Set(groups.filter((group) => group !== undefined));
}

export function costlyReadings(o: CostlySources) {
  const kept = new Map<Group, Kept>();
  let wanted = new Set<Group>();
  let stopPoll: (() => void) | undefined;
  const readers: Readonly<Record<Group, () => Promise<Part>>> = {
    performance: () => counters(o.call),
    frames: async () => ({ framesPerSecond: await o.frames() }),
    bluetooth: () => bluetooth(o.call),
    headphones: () => headphones(o.call),
  };

  // A reading that fails is logged once, and once again when it works again.
  function told(group: Group, k: Kept, error?: string): void {
    const failing = error !== undefined;
    if (failing === k.failing) return;
    k.failing = failing;
    if (failing) o.log.warn(`the device's ${group} was not read`, { error });
    else o.log.info(`the device's ${group} is read again`);
  }

  async function refresh(group: Group, k: Kept): Promise<void> {
    if (k.busy) return;
    k.busy = true;
    k.at = Date.now();
    try {
      o.merge(await readers[group]());
      told(group, k);
    } catch (error) {
      told(group, k, String(error));
    } finally {
      k.busy = false;
    }
  }

  async function tick(): Promise<void> {
    await Promise.all([...wanted].map((group) => refresh(group, keptFor(kept, group))));
  }

  function quiet(): void {
    stopPoll?.();
    stopPoll = undefined;
  }

  /** Reads `group` now if it is old. */
  function ask(group: Group): void {
    const k = keptFor(kept, group);
    if (due(o.guard, k)) void refresh(group, k);
  }

  return {
    ask,
    /** The core's fields in use: their groups are read at once and kept fresh while it reads
     *  them, and the others are left as last read. */
    want(fields: readonly string[]): void {
      const next = groupsOf(fields);
      const added = [...next].filter((group) => !wanted.has(group));
      wanted = next;
      if (wanted.size === 0) {
        quiet();
        return;
      }
      stopPoll ??= o.guard.every("the device's readings", POLL_MS, tick);
      for (const group of added) ask(group);
    },
    stop: quiet,
  };
}

/** The readings as last read. The paired Bluetooth devices, which no rule reads but a rule's
 *  editor lists, are read when that member is: a copy of the readings leaves it out and asks
 *  nothing. */
export function withPaired(readings: Part, ask: (group: Group) => void): DeviceReadings {
  const { bluetoothPaired, ...out } = readings;
  return Object.defineProperty(out, "bluetoothPaired", {
    enumerable: false,
    get() {
      ask("bluetooth");
      return bluetoothPaired;
    },
  });
}
