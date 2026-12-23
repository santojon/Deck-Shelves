// @vitest-environment jsdom
import type { AppEvent, DeviceReadings } from "@deck-shelves/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf } from "../../client/client";
import { deviceReadings } from "../../ports/device";
import { frameRate, withPaired } from "../../ports/device/costly";
import {
  batteryMoved,
  batteryOf,
  externalController,
  networkOf,
  screenOf,
} from "../../ports/device/system";
import { fakeBackend } from "./fake-client";
import { fakeGuard } from "./fake-guard";
import { fakeHome } from "./fake-home";
import { quietLog } from "./fake-loader";

type Listener = (...args: unknown[]) => void;

const FOLDERS = {
  supported: true,
  libraries: [
    { id: "1", label: "steam", category: "internal", mounted: true },
    { id: "2", label: "card", category: "external", mounted: true, sdCard: true },
    { id: "3", label: "nas", category: "network", mounted: false },
  ],
  appLibrary: {},
};
const ANSWERS = {
  get_display_state: () => ({ supported: true, external: false }),
  get_library_locations: () => FOLDERS,
  get_device_identity: () => ({ vendor: "Valve", product: "Jupiter", supported: true }),
  get_perf_snapshot: () => ({ cpuPercent: 42.5, memAvailablePercent: 60, supported: true }),
  get_bluetooth_state: () => ({
    paired: [{ mac: "aa:bb:cc:dd:ee:ff", name: "Pads" }],
    connected: ["aa:bb:cc:dd:ee:ff"],
    supported: true,
  }),
  get_audio_state: () => ({ headphones: true, supported: true }),
};

const homes: ReturnType<typeof fakeHome>[] = [];
const viewOf = (home: ReturnType<typeof fakeHome>) => home.view as Window & typeof globalThis;

function bound(answers: Record<string, () => unknown> = ANSWERS) {
  const home = fakeHome();
  homes.push(home);
  Object.defineProperty(home.view, "screen", {
    configurable: true,
    value: { width: 1280, height: 800 },
  });
  const registered = new Map<string, Set<Listener>>();
  const register = (name: string) => (listener: Listener) => {
    const set = registered.get(name) ?? new Set<Listener>();
    registered.set(name, set.add(listener));
    return { unregister: () => set.delete(listener) };
  };
  const controllers = { bound: [{}], unbound: [] as unknown[] };
  const events = new Set<(event: AppEvent) => void>();
  const scope = {
    SteamUIStore: home.store,
    ControllerStore: {
      GetControllers: () => controllers.bound,
      GetUnboundControllers: () => controllers.unbound,
    },
    SteamClient: {
      System: {
        GetSystemInfo: async () => ({ sOSVariantId: "steamos" }),
        RegisterForBatteryStateChanges: register("battery"),
        DisplayManager: { RegisterForStateChanges: register("display") },
      },
      Input: {
        RegisterForUnboundControllerListChanges: register("unbound"),
        RegisterForActiveControllerChanges: register("active"),
      },
    },
  };
  const backend = fakeBackend(answers);
  const power = fakeGuard();
  const moved = vi.fn();
  const made = deviceReadings(
    {
      client: clientOf(scope),
      call: backend.call,
      guard: power.guard,
      appEvents: {
        subscribe(listener) {
          events.add(listener);
          return () => events.delete(listener);
        },
      },
      foldersMoved: moved,
    },
    quietLog,
  );
  const heard = vi.fn();
  made.member.subscribe(heard);
  return {
    home,
    made,
    backend,
    power,
    heard,
    moved,
    controllers,
    read: () => made.member.read(),
    send(name: string, ...args: unknown[]) {
      for (const listener of [...(registered.get(name) ?? [])]) listener(...args);
    },
    wake: () => {
      for (const listener of [...events]) listener({ kind: "resume", at: Date.now() });
    },
    listening: () => [...registered.values()].reduce((sum, set) => sum + set.size, 0),
  };
}

const settled = () => vi.advanceTimersByTimeAsync(0);

describe("the device's readings", () => {
  beforeEach(() =>
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
    }),
  );
  afterEach(() => {
    vi.useRealTimers();
    for (const home of homes.splice(0)) home.close();
  });

  it("reads at the start what the device is, its screen, the external one and the folders mounted", async () => {
    const at = bound();
    await settled();
    expect(at.read()).toMatchObject({
      kind: "deck",
      family: "deck",
      screenWidth: 1280,
      screenHeight: 800,
      externalDisplay: false,
      externalController: false,
      mountedLibraries: ["1", "2"],
      mountedLibraryCategories: ["internal", "external"],
      inputMode: "gamepad",
      gameRunning: false,
    });
  });

  it("leaves out each reading the place cannot give", async () => {
    const at = bound({
      get_display_state: () => ({ supported: false, external: false }),
      get_library_locations: () => ({ supported: false }),
      get_device_identity: () => ({ supported: true }),
      get_perf_snapshot: () => ({ supported: false }),
      get_bluetooth_state: () => ({ supported: false }),
      get_audio_state: () => ({ supported: false }),
    });
    await settled();
    const { kind, ...rest } = { ...at.read() };
    expect(kind).toBe("unknown");
    expect(rest.externalDisplay).toBeUndefined();
    expect(rest.batteryLevel).toBeUndefined();
    await settled();
    const again = { ...at.read() };
    expect(again.cpuPercent).toBeUndefined();
    expect(again.bluetoothConnected).toBeUndefined();
    expect(again.headphones).toBeUndefined();
    expect(again.mountedLibraries).toEqual([]);
  });

  it("tells the battery from the client's notice, only when it changed enough", async () => {
    const at = bound();
    await settled();
    at.heard.mockClear();
    at.send("battery", { bHasBattery: true, eBatteryState: 1, flLevel: 0.81 });
    expect(at.read()).toMatchObject({ batteryLevel: 81, discharging: true, charging: false });
    at.send("battery", { bHasBattery: true, eBatteryState: 1, flLevel: 0.812 });
    at.send("battery", { bHasBattery: true, eBatteryState: 2, flLevel: 0.812 });
    expect(at.heard).toHaveBeenCalledTimes(2);
    at.send("battery", { bHasBattery: false });
    expect(at.read().batteryLevel).toBeUndefined();
  });

  it("reads the screen and the folders again after a dock, once its notices settle", async () => {
    const at = bound();
    await settled();
    const asked = at.backend.calls.length;
    at.send("display");
    at.send("display");
    await vi.advanceTimersByTimeAsync(600);
    expect(at.backend.calls.slice(asked)).toEqual(["get_display_state", "get_library_locations"]);
    expect(at.moved).toHaveBeenCalledTimes(1);
  });

  it("reads the controllers at their notices and the rest again when the system wakes", async () => {
    const at = bound();
    await settled();
    at.controllers.unbound = [{}];
    at.send("unbound");
    expect(at.read().externalController).toBe(true);
    at.controllers.unbound = [];
    at.wake();
    await settled();
    expect(at.read().externalController).toBe(false);
    expect(at.moved).toHaveBeenCalledTimes(1);
  });

  it("follows the input mode from the pad's presses and the pointer", async () => {
    const at = bound();
    await settled();
    at.home.page.body.dispatchEvent(new (viewOf(at.home).Event)("pointermove", { bubbles: true }));
    expect(at.read().inputMode).toBe("pointer");
    at.home.page.body.dispatchEvent(
      new (viewOf(at.home).CustomEvent)("vgp_onbuttondown", { bubbles: true }),
    );
    expect(at.read().inputMode).toBe("gamepad");
  });

  it("follows the network from the window's notices", async () => {
    const at = bound();
    await settled();
    const view = viewOf(at.home);
    expect(at.read().networkUp).toBe(view.navigator.onLine);
    Object.defineProperty(view.navigator, "onLine", { configurable: true, get: () => false });
    view.dispatchEvent(new view.Event("offline"));
    expect(at.read().networkUp).toBe(false);
    Object.defineProperty(view.navigator, "onLine", { configurable: true, get: () => true });
    view.dispatchEvent(new view.Event("online"));
    expect(at.read().networkUp).toBe(true);
  });

  it("follows the game running from the power guard", async () => {
    const at = bound();
    await settled();
    at.power.run(true);
    expect(at.read().gameRunning).toBe(true);
  });

  it("reads no costly reading while the core reads none of their fields, even when every reading is read", async () => {
    const at = bound();
    await settled();
    const all = { ...at.read() };
    at.made.member.fieldsInUse?.(["device.batteryLevel", "device.gameRunning"]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(all.cpuPercent).toBeUndefined();
    expect(at.backend.calls).not.toContain("get_perf_snapshot");
    expect(at.backend.calls).not.toContain("get_bluetooth_state");
    expect(at.backend.calls).not.toContain("get_audio_state");
    expect(at.power.polls.size).toBe(0);
  });

  it("reads a costly reading once the core reads its field, and keeps it fresh while it does", async () => {
    const at = bound();
    await settled();
    const asked = (method: string) => at.backend.calls.filter((call) => call === method).length;
    at.made.member.fieldsInUse?.(["device.cpuPercent", "device.headphones"]);
    await settled();
    expect(at.read()).toMatchObject({
      performanceRead: true,
      cpuPercent: 42.5,
      memoryAvailablePercent: 60,
      headphones: true,
    });
    expect(at.heard).toHaveBeenCalled();
    expect(asked("get_perf_snapshot")).toBe(1);
    expect(asked("get_bluetooth_state")).toBe(0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(asked("get_perf_snapshot")).toBe(2);
    expect(asked("get_audio_state")).toBe(2);

    at.made.member.fieldsInUse?.(["device.bluetoothConnected", "device.cpuPercent"]);
    await settled();
    expect(asked("get_bluetooth_state")).toBe(1);
    expect(asked("get_perf_snapshot")).toBe(2);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(asked("get_audio_state")).toBe(2);
    expect(at.read().bluetoothConnected).toEqual(["AA:BB:CC:DD:EE:FF"]);
  });

  it("stops keeping a costly reading fresh while a game runs, and once the core reads none", async () => {
    const at = bound();
    await settled();
    at.made.member.fieldsInUse?.(["device.cpuPercent"]);
    await settled();
    const count = () => at.backend.calls.filter((call) => call === "get_perf_snapshot").length;
    const before = count();
    at.power.run(true);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(count()).toBe(before);
    at.power.run(false);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(count()).toBe(before + 1);
    at.made.member.fieldsInUse?.([]);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(count()).toBe(before + 1);
    expect(at.power.polls.size).toBe(0);
  });

  it("reads the paired Bluetooth devices when a rule's editor reads them, and not for a copy of the readings", async () => {
    const at = bound();
    await settled();
    expect("bluetoothPaired" in { ...at.read() }).toBe(false);
    expect(at.backend.calls).not.toContain("get_bluetooth_state");
    expect(at.read().bluetoothPaired).toBeUndefined();
    await settled();
    expect(at.read().bluetoothPaired).toEqual([{ address: "AA:BB:CC:DD:EE:FF", name: "Pads" }]);
    expect(at.backend.calls.filter((call) => call === "get_bluetooth_state")).toHaveLength(1);
    expect(at.power.polls.size).toBe(0);
  });

  it("lets go of every notice, listener and timer when stopped", async () => {
    const at = bound();
    await settled();
    at.made.member.fieldsInUse?.(["device.cpuPercent"]);
    at.made.stop();
    expect(at.listening()).toBe(0);
    expect(at.power.polls.size).toBe(0);
  });
});

describe("the device's readings, piece by piece", () => {
  it("count a battery change in steps of 5 %, and any change of state", () => {
    const at = (level: number, state = 1) => batteryOf({ hasBattery: true, state, level });
    expect(batteryMoved(at(0.8), at(0.81))).toBe(false);
    expect(batteryMoved(at(0.8), at(0.86))).toBe(true);
    expect(batteryMoved(at(0.8), at(0.8, 3))).toBe(true);
    expect(at(0.5, 3)).toEqual({ batteryLevel: 50, charging: true, discharging: false });
  });

  it("give no battery, controller or screen where the client gives none", () => {
    const client = clientOf({});
    expect(batteryOf(undefined)).toEqual({
      batteryLevel: undefined,
      charging: undefined,
      discharging: undefined,
    });
    expect(externalController(client)).toEqual({});
    expect(screenOf(client)).toEqual({});
  });

  it("answer the network as unknown where the window does not tell it", () => {
    expect(networkOf(clientOf({}))).toEqual({});
  });

  it("give the readings as last read, and ask for the paired devices only as that member is read", () => {
    const ask = vi.fn();
    const paired = [{ address: "AA", name: "Pads" }];
    const readings: DeviceReadings = withPaired(
      { kind: "deck", cpuPercent: 10, bluetoothPaired: paired },
      ask,
    );
    expect({ ...readings }).toEqual({ kind: "deck", cpuPercent: 10 });
    expect(ask).not.toHaveBeenCalled();
    expect(readings.bluetoothPaired).toBe(paired);
    expect(ask).toHaveBeenCalledWith("bluetooth");
  });

  it("measure the frame rate over a run of frames, and none from a window that draws none", async () => {
    let at = 0;
    const frames = new Map<number, (time: number) => void>();
    const drawing = {
      requestAnimationFrame(run: (time: number) => void) {
        frames.set(frames.size + 1, run);
        return frames.size;
      },
      cancelAnimationFrame: vi.fn(),
    };
    const measured = frameRate(drawing);
    for (let i = 1; i <= 40 && frames.has(i); i++) {
      at += 1000 / 60;
      frames.get(i)?.(at);
    }
    expect(await measured).toBe(60);
    vi.useFakeTimers();
    const silent = frameRate({ requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} });
    vi.advanceTimersByTime(2_000);
    expect(await silent).toBeUndefined();
    vi.useRealTimers();
  });
});
