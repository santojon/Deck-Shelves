// The device's readings the client tells by itself, or the backend reads once at a change: the
// battery, the screen and whether it is an external one, the controllers, the library folders
// mounted, and what the device is.
import type { DeviceReadings, Logger } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { itemsOf, numberOf, textOf, tried } from "../../client/values";
import { mainWindowOf } from "../../client/windows";
import { placement } from "../library/backend";
import { memberOf, methodOf } from "../shape";

export type Part = Partial<DeviceReadings>;
export type Call = (method: string, args?: Readonly<Record<string, unknown>>) => Promise<unknown>;

// The client's battery states: unknown, discharging, charging and full.
const DISCHARGING = 1;
const CHARGING = new Set([2, 3]);
const NO_BATTERY: Part = { batteryLevel: undefined, charging: undefined, discharging: undefined };
// The machine names of the device's boards.
const DECK_BOARDS = new Set(["jupiter", "galileo"]);

/** The battery as the client's notice of it tells. */
export function batteryOf(notice: unknown): Part {
  if (memberOf(notice, "bHasBattery") !== true) return NO_BATTERY;
  const state = numberOf(memberOf(notice, "eBatteryState"));
  const level = numberOf(memberOf(notice, "flLevel"));
  return {
    batteryLevel: level === undefined ? undefined : Math.min(100, Math.max(0, level * 100)),
    charging: state !== undefined && CHARGING.has(state),
    discharging: state === DISCHARGING,
  };
}

// The notice comes at every tick of the time left: a change counts in steps of 5 %.
const step = (level: number | undefined) => (level === undefined ? -1 : Math.round(level / 5));

/** Whether the battery changed enough to tell. */
export const batteryMoved = (before: Part, after: Part) =>
  step(before.batteryLevel) !== step(after.batteryLevel) ||
  before.charging !== after.charging ||
  before.discharging !== after.discharging;

/** The size of the controller interface's screen: the plugin's own context says 1. */
export function screenOf(client: Client): Part {
  const screen = memberOf(mainWindowOf(client)?.view, "screen");
  const width = numberOf(memberOf(screen, "width"));
  const height = numberOf(memberOf(screen, "height"));
  if (!width || !height || width <= 1 || height <= 1) return {};
  return { screenWidth: width, screenHeight: height };
}

/** Whether a screen other than the device's own is connected, when the backend can tell. */
export async function externalDisplay(call: Call): Promise<Part> {
  const answer = await call("get_display_state");
  const supported = memberOf(answer, "supported") === true;
  return { externalDisplay: supported ? memberOf(answer, "external") === true : undefined };
}

/** Whether a controller other than the device's own is connected; the device's own is the one
 *  bound controller it always has. */
export function externalController(client: Client): Part {
  const store = client.controllers;
  const bound = methodOf(store, "GetControllers");
  if (!bound) return {};
  const unbound = methodOf(store, "GetUnboundControllers");
  const many = itemsOf(tried(bound)).length > 1;
  return { externalController: many || itemsOf(tried(() => unbound?.())).length > 0 };
}

/** The library folders mounted now, and their kinds. */
export async function mountedFolders(call: Call): Promise<Part> {
  const mounted = (await placement(call)).folders.filter((folder) => folder.mounted);
  return {
    mountedLibraries: mounted.map((folder) => folder.id),
    mountedLibraryCategories: mounted.map((folder) => folder.kind),
  };
}

function isDeck(variant: unknown, identity: unknown): boolean {
  if (textOf(variant)?.toLowerCase() === "steamdeck") return true;
  const vendor = textOf(memberOf(identity, "vendor"))?.toLowerCase() ?? "";
  const board = textOf(memberOf(identity, "product"))?.toLowerCase() ?? "";
  return vendor.includes("valve") && DECK_BOARDS.has(board);
}

/** What the device is, by the client's system and the backend's reading of the board. Only the
 *  one device is told with confidence; any other is unknown. */
export async function identityOf(client: Client, call: Call, log: Logger): Promise<Part> {
  const info = methodOf(memberOf(client.steam, "System"), "GetSystemInfo");
  const [system, identity] = await Promise.all([
    Promise.resolve(tried(() => info?.())).catch(() => undefined),
    call("get_device_identity").catch((error: unknown) => {
      log.warn("the device's identity was not read", { error: String(error) });
      return undefined;
    }),
  ]);
  const deck = isDeck(memberOf(system, "sOSVariantId"), identity);
  return { kind: deck ? "deck" : "unknown", family: deck ? "deck" : "unknown" };
}
