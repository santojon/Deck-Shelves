// The client's idle timeouts, which the plugin's screensaver turns off while it is on, and whether
// the client's own screensaver shows, through the steam package's reader of the client's settings.
import type { ClientSettingsPort, IdleTimeouts, Logger } from "@deck-shelves/core";
import type { ClientSettings } from "@open-gaming-tools/steam";
import type { Client } from "../client/client";

type Side = keyof IdleTimeouts;

const SIDES: readonly Side[] = ["onPower", "onBattery"];
// A write counts once the client's settings give it back, within this long.
const SHOWN_WITHIN_MS = 1_500;
const READS = 10;

export interface ClientSettingsSources {
  readonly client: Pick<Client, "settings">;
}

const later = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const shows = (settings: ClientSettings, timeouts: IdleTimeouts) => {
  const now = settings.screensaverTimeouts();
  return SIDES.every((side) => timeouts[side] === undefined || now?.[side] === timeouts[side]);
};

async function givenBack(settings: ClientSettings, timeouts: IdleTimeouts): Promise<boolean> {
  for (let read = 0; read <= READS; read += 1) {
    if (shows(settings, timeouts)) return true;
    await later(SHOWN_WITHIN_MS / READS);
  }
  return false;
}

async function written(settings: ClientSettings, timeouts: IdleTimeouts): Promise<void> {
  const sent = settings.setScreensaverTimeouts(timeouts);
  if (!sent.ok) throw new Error(`the client took no idle timeouts: ${sent.reason}`);
  if (!(await givenBack(settings, timeouts))) throw new Error("the idle timeouts did not change");
}

/** The writer: the first write is proven by sending back the value the client has before it
 *  sends anything else. */
function writerOf(settings: ClientSettings) {
  let proven: Promise<void> | undefined;
  const prove = async () => {
    const now = settings.screensaverTimeouts()?.onPower;
    if (now === undefined) throw new Error("the client's settings cannot be written");
    await written(settings, { onPower: now });
  };
  return async (timeouts: IdleTimeouts) => {
    proven ??= prove();
    // A write that was not proven is proven again at the next one.
    await proven.catch((error: unknown) => {
      proven = undefined;
      throw error;
    });
    await written(settings, timeouts);
  };
}

const given = (timeouts: IdleTimeouts): IdleTimeouts =>
  Object.fromEntries(SIDES.flatMap((side) => (timeouts[side] === undefined ? [] : [[side, timeouts[side]]])));

/** The port, or undefined where the client gives no way to its idle timeouts. */
export function clientSettingsPort(
  from: ClientSettingsSources,
  log: Logger,
): ClientSettingsPort | undefined {
  const { settings } = from.client;
  const report = settings.report();
  if (report.screensaverTimeouts.length !== SIDES.length || !report.writer) return undefined;
  const write = writerOf(settings);
  return {
    readIdle: async (): Promise<IdleTimeouts> => ({ ...settings.screensaverTimeouts() }),
    async writeIdle(timeouts) {
      const sides = given(timeouts);
      if (Object.keys(sides).length === 0) return;
      try {
        await write(sides);
        log.debug("the client's idle timeouts were written", { ...sides });
      } catch (error) {
        log.warn("the client's idle timeouts were not written", { error: String(error) });
        throw error;
      }
    },
    ...(report.navigation ? { screensaverShown: () => settings.screensaverShown() === true } : {}),
  };
}
