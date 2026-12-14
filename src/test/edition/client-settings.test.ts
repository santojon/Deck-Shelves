import type { ClientSettings, IdleTimeouts } from "@open-gaming-tools/steam";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf } from "../../client/client";
import { clientSettingsPort } from "../../ports/client-settings";
import { quietLog } from "./fake-loader";

const ON_POWER = "system_idle_screensaver_ac_sec";
const ON_BATTERY = "system_idle_screensaver_battery_sec";

/** A client with its idle timeouts, whose writes the stand-in applies unless told not to. */
function place(given: { settings?: Record<string, unknown>; applies?: boolean; refuses?: boolean } = {}) {
  const store: Record<string, unknown> = given.settings ?? { [ON_POWER]: 300, [ON_BATTERY]: 120 };
  const scope = { settingsStore: { clientSettings: store }, SteamClient: { Settings: { SetSetting() {} } } };
  const read = clientOf(scope).settings;
  const sent: IdleTimeouts[] = [];
  const keys = { onPower: ON_POWER, onBattery: ON_BATTERY } as const;
  const apply = (timeouts: IdleTimeouts) => {
    for (const [side, value] of Object.entries(timeouts)) store[keys[side as keyof IdleTimeouts]] = value;
  };
  const settings: ClientSettings = {
    ...read,
    setScreensaverTimeouts(timeouts) {
      if (given.refuses) return { ok: false, reason: "refused" };
      sent.push(timeouts);
      if (given.applies !== false) apply(timeouts);
      return { ok: true };
    },
  };
  const port = (over: Partial<ClientSettings> = {}) =>
    clientSettingsPort({ client: { settings: { ...settings, ...over } } }, quietLog);
  return { store, sent, port, settings };
}

describe("the Client settings binding", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reads the client's idle timeouts on power and on battery", async () => {
    expect(await place().port()?.readIdle()).toEqual({ onPower: 300, onBattery: 120 });
  });

  it("is left out where the client keeps no idle timeouts or offers no writer", () => {
    expect(place({ settings: {} }).port()).toBeUndefined();
    expect(place({ settings: { [ON_POWER]: 300 } }).port()).toBeUndefined();
    const at = place();
    expect(at.port({ report: () => ({ ...at.settings.report(), writer: false }) })).toBeUndefined();
  });

  it("writes through the client's settings, proven by sending back the value it had first", async () => {
    const at = place();
    await at.port()?.writeIdle({ onPower: 0, onBattery: 0 });
    expect(at.sent).toEqual([{ onPower: 300 }, { onPower: 0, onBattery: 0 }]);
    expect(at.store[ON_POWER]).toBe(0);
  });

  it("writes only the timeouts given, and nothing for none", async () => {
    const at = place();
    const port = at.port();
    await port?.writeIdle({ onBattery: 60 });
    expect(at.sent.at(-1)).toEqual({ onBattery: 60 });
    expect(at.store[ON_POWER]).toBe(300);
    await port?.writeIdle({});
    expect(at.sent).toHaveLength(2);
  });

  it("proves the write once", async () => {
    const at = place();
    const port = at.port();
    await port?.writeIdle({ onPower: 0 });
    await port?.writeIdle({ onPower: 300 });
    expect(at.sent).toEqual([{ onPower: 300 }, { onPower: 0 }, { onPower: 300 }]);
  });

  it("fails a write the settings never show, after a short wait", async () => {
    const writing = place({ applies: false }).port()?.writeIdle({ onPower: 0 });
    const failed = expect(writing).rejects.toThrow("did not change");
    await vi.advanceTimersByTimeAsync(2_000);
    await failed;
  });

  it("fails a write the client does not take", async () => {
    await expect(place({ refuses: true }).port()?.writeIdle({ onPower: 0 })).rejects.toThrow("refused");
  });

  it("says whether the client's own screensaver shows, where the navigation tells", () => {
    const at = place();
    let shown: boolean | undefined = false;
    const port = at.port({
      screensaverShown: () => shown,
      report: () => ({ ...at.settings.report(), navigation: true }),
    });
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
