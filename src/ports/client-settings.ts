// The client's idle timeouts, which the plugin's screensaver turns off while it is on, and whether
// the client's own screensaver shows. The client writes its settings only through a function of
// its modules, found among their exports: the port is there only on a client whose modules export.
import type { ClientSettingsPort, IdleTimeouts, Logger } from "@deck-shelves/core";
import type { Client } from "../client/client";
import { held, itemsOf, numberOf, tried } from "../client/values";
import { isObject, memberOf, methodOf } from "./shape";

const ON_POWER = "system_idle_screensaver_ac_sec";
const ON_BATTERY = "system_idle_screensaver_battery_sec";
const KEYS = [
  ["onPower", ON_POWER],
  ["onBattery", ON_BATTERY],
] as const;
const SETTER = ".SetSetting(";
// How long a write has to show in the settings, looked at this often.
const READ_BACK_MS = 1_500;
const LOOK_MS = 150;
// The navigation tree the client opens its own screensaver in.
const SCREENSAVER_TREE = "ScreensaverPopup";

type Setter = (key: string, value: number) => unknown;

export interface ClientSettingsSources {
  readonly client: Client;
  /** The loader's UI library, whose walk visits the client's modules. */
  readonly library: unknown;
  /** The client's global object. */
  readonly scope: unknown;
}

const settingsOf = (client: Client) => memberOf(client.settings, "clientSettings");
const idleOf = (client: Client, key: string) => numberOf(memberOf(settingsOf(client), key));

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

async function readBack(client: Client, key: string, value: number): Promise<boolean> {
  for (let waited = 0; waited <= READ_BACK_MS; waited += LOOK_MS) {
    if (idleOf(client, key) === value) return true;
    await wait(LOOK_MS);
  }
  return false;
}

async function written(client: Client, set: Setter, key: string, value: number): Promise<void> {
  set(key, value);
  if (!(await readBack(client, key, value))) throw new Error(`${key} did not change`);
}

/** The writer: the setter is looked for at the first write, and proven by writing back the value
 *  the client has before it writes anything else. */
function writerOf(from: ClientSettingsSources) {
  let proven: Promise<Setter> | undefined;
  const prove = async (): Promise<Setter> => {
    const set = setterIn(from.library);
    const now = idleOf(from.client, ON_POWER);
    if (!set || now === undefined) throw new Error("the client's settings cannot be written");
    await written(from.client, set, ON_POWER, now);
    return set;
  };
  return async (key: string, value: number) => {
    proven ??= prove();
    // A setter that was not proven is looked for again at the next write.
    const set = await proven.catch((error: unknown) => {
      proven = undefined;
      throw error;
    });
    await written(from.client, set, key, value);
  };
}

async function writeOne(
  write: ReturnType<typeof writerOf>,
  key: string,
  value: number | undefined,
) {
  if (value !== undefined) await write(key, value);
}

function treesOf(scope: unknown): unknown[] {
  const controller = memberOf(scope, "FocusNavController");
  const context =
    memberOf(controller, "m_ActiveContext") ?? memberOf(controller, "m_LastActiveContext");
  return itemsOf(memberOf(context, "m_rgGamepadNavigationTrees"));
}

const shows = (tree: unknown) =>
  memberOf(tree, "m_ID") === SCREENSAVER_TREE &&
  tried(() => methodOf(tree, "BIsActive")?.()) === true;

/** The port, or undefined where the client gives no way to its idle timeouts. */
export function clientSettingsPort(
  from: ClientSettingsSources,
  log: Logger,
): ClientSettingsPort | undefined {
  const exported = Array.isArray(memberOf(from.scope, "webpackChunksteamui"));
  const readable =
    idleOf(from.client, ON_POWER) !== undefined && idleOf(from.client, ON_BATTERY) !== undefined;
  if (!exported || !readable || !methodOf(from.library, "findModule")) return undefined;
  const write = writerOf(from);
  const navigation = isObject(memberOf(from.scope, "FocusNavController"));
  return {
    readIdle: async (): Promise<IdleTimeouts> =>
      held({ onPower: idleOf(from.client, ON_POWER), onBattery: idleOf(from.client, ON_BATTERY) }),
    async writeIdle(timeouts) {
      try {
        for (const [field, key] of KEYS) await writeOne(write, key, timeouts[field]);
      } catch (error) {
        log.warn("the client's idle timeouts were not written", { error: String(error) });
        throw error;
      }
    },
    ...(navigation ? { screensaverShown: () => treesOf(from.scope).some(shows) } : {}),
  };
}
