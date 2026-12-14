// The client's idle timeouts, which the plugin's screensaver turns off while it is on, and whether
// the client's own screensaver shows. The client writes its settings only through a function of
// its modules, found among their exports: the port is there only on a client whose modules export.
import type { ClientSettingsPort, IdleTimeouts, Logger } from "@deck-shelves/core";
import type { Client } from "../client/client";
import { tried } from "../client/values";
import { isObject, memberOf, methodOf } from "./shape";

type Side = keyof IdleTimeouts;

// The client's own keys for each side, which its setter takes.
const KEYS: Readonly<Record<Side, string>> = {
  onPower: "system_idle_screensaver_ac_sec",
  onBattery: "system_idle_screensaver_battery_sec",
};
const SIDES: readonly Side[] = ["onPower", "onBattery"];
const SETTER = ".SetSetting(";
// How long a write has to show in the settings, looked at this often.
const READ_BACK_MS = 1_500;
const LOOK_MS = 150;

type Setter = (key: string, value: number) => unknown;

export interface ClientSettingsSources {
  readonly client: Client;
  /** The loader's UI library, whose walk visits the client's modules. */
  readonly library: unknown;
  /** The client's global object. */
  readonly scope: unknown;
}

const idleOf = (client: Client, side: Side) => client.settings.screensaverTimeouts()?.[side];

function codeOf(value: unknown): string {
  return tried(() => Function.prototype.toString.call(value)) ?? "";
}

const isSetter = (value: unknown): value is Setter =>
  typeof value === "function" && value.length === 2 && codeOf(value).includes(SETTER);

const moduleValues = (module: unknown): unknown[] =>
  isObject(module) ? Object.keys(module).map((name) => tried(() => module[name])) : [];

/** The client's own setter, found once among its modules' exports. */
function setterIn(library: unknown): Setter | undefined {
  let found: Setter | undefined;
  tried(() =>
    methodOf(
      library,
      "findModule",
    )?.((module: unknown) => {
      found = moduleValues(module).find(isSetter);
      return found !== undefined;
    }),
  );
  return found;
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function readBack(client: Client, side: Side, value: number): Promise<boolean> {
  for (let waited = 0; waited <= READ_BACK_MS; waited += LOOK_MS) {
    if (idleOf(client, side) === value) return true;
    await wait(LOOK_MS);
  }
  return false;
}

async function written(client: Client, set: Setter, side: Side, value: number): Promise<void> {
  set(KEYS[side], value);
  if (!(await readBack(client, side, value))) throw new Error(`${KEYS[side]} did not change`);
}

/** The writer: the setter is looked for at the first write, and proven by writing back the value
 *  the client has before it writes anything else. */
function writerOf(from: ClientSettingsSources) {
  let proven: Promise<Setter> | undefined;
  const prove = async (): Promise<Setter> => {
    const set = setterIn(from.library);
    const now = idleOf(from.client, "onPower");
    if (!set || now === undefined) throw new Error("the client's settings cannot be written");
    await written(from.client, set, "onPower", now);
    return set;
  };
  return async (side: Side, value: number) => {
    proven ??= prove();
    // A setter that was not proven is looked for again at the next write.
    const set = await proven.catch((error: unknown) => {
      proven = undefined;
      throw error;
    });
    await written(from.client, set, side, value);
  };
}

async function writeOne(
  write: ReturnType<typeof writerOf>,
  side: Side,
  value: number | undefined,
) {
  if (value !== undefined) await write(side, value);
}

/** The port, or undefined where the client gives no way to its idle timeouts. */
export function clientSettingsPort(
  from: ClientSettingsSources,
  log: Logger,
): ClientSettingsPort | undefined {
  const { settings } = from.client;
  const exported = Array.isArray(memberOf(from.scope, "webpackChunksteamui"));
  const readable = settings.report().screensaverTimeouts.length === SIDES.length;
  if (!exported || !readable || !methodOf(from.library, "findModule")) return undefined;
  const write = writerOf(from);
  return {
    readIdle: async (): Promise<IdleTimeouts> => ({ ...settings.screensaverTimeouts() }),
    async writeIdle(timeouts) {
      try {
        for (const side of SIDES) await writeOne(write, side, timeouts[side]);
      } catch (error) {
        log.warn("the client's idle timeouts were not written", { error: String(error) });
        throw error;
      }
    },
    ...(settings.report().navigation
      ? { screensaverShown: () => settings.screensaverShown() === true }
      : {}),
  };
}
