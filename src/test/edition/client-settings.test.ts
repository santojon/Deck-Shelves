import type { ClientSettings } from "@open-gaming-tools/steam";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf } from "../../client/client";
import { clientSettingsPort } from "../../ports/client-settings";
import { quietLog } from "./fake-loader";

const ON_POWER = "system_idle_screensaver_ac_sec";
const ON_BATTERY = "system_idle_screensaver_battery_sec";

/** A client whose modules export, with its settings and the function that writes them. */
function place(
  given: { exported?: boolean; settings?: Record<string, unknown>; writes?: boolean } = {},
) {
  const settings: Record<string, unknown> = given.settings ?? {
    [ON_POWER]: 300,
    [ON_BATTERY]: 120,
  };
  const written: [string, unknown][] = [];
  const steam = {
    Settings: {
      SetSetting(key: string, value: unknown) {
        written.push([key, value]);
        if (given.writes !== false) settings[key] = value;
      },
    },
  };
  // The client's own writer: two parameters, and its call of the settings' setter.
  const setter = (key: string, value: unknown) => steam.Settings.SetSetting(key, value);
  // Another function of theirs calls the setter too, but takes three parameters and writes
  // nothing without the third.
  const three = (key: string, value: unknown, now?: boolean) =>
    now && steam.Settings.SetSetting(key, value);
  const modules = [
    { other: (a: unknown) => a, pair: (a: unknown, b: unknown) => [a, b], three },
    { setter },
  ];
  const library = {
    findModule(take: (module: unknown) => boolean) {
      return modules.find((module) => take(module));
    },
  };
  const scope: Record<string, unknown> = {
    settingsStore: { clientSettings: settings },
    ...(given.exported === false ? {} : { webpackChunksteamui: [] }),
  };
  const port = () => clientSettingsPort({ client: clientOf(scope), library, scope }, quietLog);
  return { scope, settings, written, port, library };
}

describe("the Client settings binding", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reads the client's idle timeouts on power and on battery", async () => {
    const port = place().port();
    expect(await port?.readIdle()).toEqual({ onPower: 300, onBattery: 120 });
  });

  it("is left out on a client whose modules do not export", () => {
    expect(place({ exported: false }).port()).toBeUndefined();
  });

  it("is left out where the client keeps no idle timeouts", () => {
    expect(place({ settings: {} }).port()).toBeUndefined();
    expect(place({ settings: { [ON_POWER]: 300 } }).port()).toBeUndefined();
  });

  it("writes through the client's own setter, proven by writing back the value it had first", async () => {
    const at = place();
    await at.port()?.writeIdle({ onPower: 0, onBattery: 0 });
    expect(at.written).toEqual([
      [ON_POWER, 300],
      [ON_POWER, 0],
      [ON_BATTERY, 0],
    ]);
    expect(at.settings[ON_POWER]).toBe(0);
  });

  it("writes only the timeouts given", async () => {
    const at = place();
    await at.port()?.writeIdle({ onBattery: 60 });
    expect(at.written.at(-1)).toEqual([ON_BATTERY, 60]);
    expect(at.settings[ON_POWER]).toBe(300);
  });

  it("proves the setter once", async () => {
    const at = place();
    const port = at.port();
    await port?.writeIdle({ onPower: 0 });
    await port?.writeIdle({ onPower: 300 });
    expect(at.written.filter(([, value]) => value === 300)).toHaveLength(2);
    expect(at.written).toHaveLength(3);
  });

  it("fails a write the settings never show, after a short wait", async () => {
    const at = place({ writes: false });
    const writing = at.port()?.writeIdle({ onPower: 0 });
    const failed = expect(writing).rejects.toThrow("did not change");
    await vi.advanceTimersByTimeAsync(2_000);
    await failed;
  });

  it("fails a write where no setter of the client's is found", async () => {
    const at = place();
    at.library.findModule = () => undefined;
    await expect(at.port()?.writeIdle({ onPower: 0 })).rejects.toThrow("cannot be written");
  });

  it("says whether the client's own screensaver shows, where the navigation tells", () => {
    const at = place();
    const client = clientOf(at.scope);
    let shown: boolean | undefined = false;
    const settings: ClientSettings = {
      ...client.settings,
      screensaverShown: () => shown,
      report: () => ({ ...client.settings.report(), navigation: true }),
    };
    const port = clientSettingsPort(
      { client: { ...client, settings }, library: at.library, scope: at.scope },
      quietLog,
    );
    expect(port?.screensaverShown?.()).toBe(false);
    shown = true;
    expect(port?.screensaverShown?.()).toBe(true);
    // A navigation that stops telling reads as no screensaver.
    shown = undefined;
    expect(port?.screensaverShown?.()).toBe(false);
  });

  it("leaves the screensaver's state out where no navigation tells it", () => {
    expect(place().port()?.screensaverShown).toBeUndefined();
  });
});
