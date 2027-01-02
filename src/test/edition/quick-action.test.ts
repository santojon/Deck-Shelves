import { describe, expect, it } from "vitest";
import { game, library } from "./bound-library";

const READY = 11;

// A copy of the game on this device, and one on another of the account's devices.
const here = (more: Record<string, unknown> = {}) => ({
  clientid: "0",
  installed: true,
  display_status: READY,
  ...more,
});
const there = (more: Record<string, unknown> = {}) => ({
  clientid: "42",
  installed: true,
  display_status: READY,
  ...more,
});
const notHere = (more: Record<string, unknown> = {}) => ({
  clientid: "0",
  display_status: 9,
  ...more,
});

function actionOf(overview: Record<string, unknown>) {
  const bound = library({ apps: [game(overview)] });
  return { ...bound, action: bound.port.quickAction?.(10) };
}

const kindOf = (...copies: unknown[]) => actionOf({ per_client_data: copies }).action?.kind;

function ran(...copies: unknown[]) {
  const { action, fake, navigation } = actionOf({ per_client_data: copies });
  action?.run();
  return { asked: fake.asked, navigation };
}

describe("the quick action", () => {
  it.each([
    { state: "ready to launch", status: READY, kind: "play" },
    { state: "launching", status: 1, kind: "resume" },
    { state: "running", status: 4, kind: "resume" },
    { state: "its update paused", status: 18, kind: "update" },
    { state: "its update queued", status: 19, kind: "update" },
    { state: "its update required", status: 20, kind: "update" },
    { state: "its update failed", status: 39, kind: "update" },
    { state: "its download paused", status: 22, kind: "update" },
    { state: "its download queued", status: 23, kind: "update" },
    { state: "its download required", status: 24, kind: "update" },
    { state: "its download failed", status: 38, kind: "update" },
    { state: "being uninstalled", status: 2, kind: "uninstall" },
    { state: "updating", status: 6, kind: "pause" },
    { state: "downloading", status: 7, kind: "pause" },
    { state: "validating with bytes moving", status: 5, progress: 40, kind: "pause" },
    { state: "validating before any byte", status: 5, progress: 0, kind: "update" },
    { state: "validating with no progress told", status: 5, kind: "update" },
    { state: "installing before it starts", status: 3, progress: 0, kind: "update" },
    { state: "installing", status: 3, progress: 12, kind: "pause" },
    { state: "installing with no progress told", status: 3, kind: "pause" },
    { state: "in a status with no action of its own", status: 8, kind: "play" },
  ])("is $kind for a game installed here, $state", ({ status, progress, kind }) => {
    expect(kindOf(here({ display_status: status, status_percentage: progress }))).toBe(kind);
  });

  it("goes by this device's copy, whatever status the overview keeps beside it", () => {
    const { action } = actionOf({ display_status: 6, per_client_data: [here()] });
    expect(action?.kind).toBe("play");
    expect(actionOf({ per_client_data: [here({ display_status: 6 })] }).action?.kind).toBe("pause");
  });

  it("is install for a game that is on no device, or only waits to be installed here", () => {
    expect(kindOf(notHere())).toBe("install");
    expect(kindOf(notHere(), there())).toBe("install");
    expect(kindOf()).toBe("install");
  });

  it("is stream for a game that only another device has ready", () => {
    expect(kindOf(there())).toBe("stream");
    expect(kindOf(notHere({ is_invalid_os_type: true }), there())).toBe("stream");
    expect(kindOf(notHere({ is_available_on_current_platform: false }), there())).toBe("stream");
    expect(kindOf(notHere({ display_status: 0 }), { clientid: "42", display_status: READY })).toBe(
      "stream",
    );
  });

  it("is the other device's own update or pause while that copy waits for one", () => {
    expect(kindOf(there({ display_status: 19 }))).toBe("update");
    expect(kindOf(there({ display_status: 7 }))).toBe("pause");
  });

  it("reads the copies on other devices where the overview lists them apart", () => {
    const overview = { per_client_data: [notHere({ display_status: 0 })] };
    expect(actionOf(overview).action).toBeUndefined();
    const elsewhere = { ...overview, remote_per_client_data: [there()] };
    expect(actionOf(elsewhere).action?.kind).toBe("stream");
  });

  it("is none for a game that cannot be installed here and no other device has", () => {
    expect(kindOf(notHere({ is_invalid_os_type: true }))).toBeUndefined();
    expect(kindOf(notHere({ display_status: 0 }))).toBeUndefined();
  });

  it("is none for an app the client does not list", () => {
    expect(library({ apps: [game()] }).port.quickAction?.(999)).toBeUndefined();
  });

  it("without copies listed, goes by the overview's own installed flag", () => {
    expect(actionOf({ installed: true }).action?.kind).toBe("play");
    expect(actionOf({ installed: true, display_status: 19 }).action?.kind).toBe("play");
    expect(actionOf({ installed: false }).action?.kind).toBe("install");
  });

  it("plays, updates and pauses through the client's own calls", () => {
    expect(ran(here()).asked).toEqual(["RunGame 10  -1 500"]);
    expect(ran(here({ display_status: 19 })).asked).toEqual(["ResumeAppUpdate 10 0"]);
    expect(ran(here({ display_status: 7 })).asked).toEqual(["EnableAllDownloads false 0"]);
  });

  it("plays a shortcut by the game id the client gives it, which is not its app id", () => {
    const gameId = "13601210194288705536";
    const { action, fake } = actionOf({ per_client_data: [here()], GetGameID: () => gameId });
    action?.run();
    expect(fake.asked).toEqual([`RunGame ${gameId}  -1 500`]);
  });

  it("updates and pauses a copy on the device that holds it", () => {
    expect(ran(there({ display_status: 19 })).asked).toEqual(["ResumeAppUpdate 10 42"]);
    expect(ran(there({ display_status: 7 })).asked).toEqual(["EnableAllDownloads false 42"]);
  });

  it.each([
    { kind: "install", copies: [notHere()] },
    { kind: "stream", copies: [there()] },
    { kind: "resume", copies: [here({ display_status: 4 })] },
    { kind: "uninstall", copies: [here({ display_status: 2 })] },
  ])("opens the app's own page for $kind, which only that page does", ({ copies }) => {
    expect(ran(...copies)).toEqual({ asked: [], navigation: ["/library/app/10"] });
  });

  it("does nothing on a client that lacks the call, and never throws", () => {
    const { action, fake } = actionOf({ per_client_data: [here()] });
    Reflect.deleteProperty(fake.scope.SteamClient.Apps, "RunGame");
    expect(() => action?.run()).not.toThrow();
    expect(fake.asked).toEqual([]);
  });

  it("reads the state again each time it is asked", () => {
    const { port, fake } = library({ apps: [game({ per_client_data: [here()] })] });
    expect(port.quickAction?.(10)?.kind).toBe("play");
    fake.apps.set(10, game({ per_client_data: [here({ display_status: 7 })] }));
    expect(port.quickAction?.(10)?.kind).toBe("pause");
  });
});
