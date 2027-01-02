// The plugin's own timers on the test's clock, and nothing React schedules for itself. jsdom's
// frame and focus timers, shared by a file's tests, stay real: one taken by the test's clock would
// never fire, and no frame after it would come.
import { vi } from "vitest";

// Whether jsdom itself calls: the caller's line comes after the error's, this function's and the
// stand-in's.
const fromJsdom = () => /[\\/]jsdom[\\/]lib[\\/]/.test(new Error().stack?.split("\n")[3] ?? "");

export function fakeWaits(): void {
  const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  // The time stands still with them, so a slow machine gives a test no timer that is not its own.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const fake = { set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  const jsdoms = new Set<unknown>();
  globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
    if (!fromJsdom()) return fake.set(...args);
    const timer = real.set(...args);
    jsdoms.add(timer);
    return timer;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((timer?: Parameters<typeof clearTimeout>[0]) => {
    if (jsdoms.delete(timer)) real.clear(timer);
    else fake.clear(timer);
  }) as typeof clearTimeout;
}
