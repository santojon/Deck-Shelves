// @vitest-environment jsdom
import type { AppEvent } from "@deck-shelves/core";
import { createAppLifecycle } from "@open-gaming-tools/steam";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appEventsPort } from "../../ports/app-events";
import { fakeClient } from "./fake-client";
import { quietLog } from "./fake-loader";

const NOW = Date.parse("2026-10-15T15:00:00Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

function page() {
  const made = document.implementation.createHTMLDocument("plugin");
  let hidden = false;
  Object.defineProperty(made, "hidden", { get: () => hidden });
  const show = (shown: boolean) => {
    hidden = !shown;
    made.dispatchEvent(new Event("visibilitychange"));
  };
  return { made, show };
}

function events(scope: object = fakeClient().scope) {
  const own = page();
  const lifecycle = createAppLifecycle({
    global: scope,
    notices: ["lifetime", "suspend", "resume"],
    now: () => Date.now(),
  });
  const bound = appEventsPort(lifecycle, own.made, quietLog);
  const heard: AppEvent[] = [];
  const off = bound.port.subscribe((event) => heard.push(event));
  return { heard, off, show: own.show, ...bound };
}

/** The fake client and the app events bound to it. */
function bound() {
  const fake = fakeClient();
  return { fake, ...events(fake.scope) };
}

describe("the app events", () => {
  it("tell an app starting and stopping, with its id and the time", () => {
    const { fake, heard } = bound();
    fake.send("lifetime", { unAppID: 1001, nInstanceID: 7, bRunning: true });
    fake.send("lifetime", { unAppID: 1001, nInstanceID: 7, bRunning: false });
    expect(heard).toEqual([
      { kind: "start", appId: 1001, at: NOW },
      { kind: "stop", appId: 1001, at: NOW },
    ]);
  });

  it("drop a notice without an app id or without saying whether it runs", () => {
    const { fake, heard } = bound();
    fake.send("lifetime", { unAppID: 0, bRunning: true });
    fake.send("lifetime", { unAppID: 1001 });
    fake.send("lifetime", undefined);
    expect(heard).toEqual([]);
  });

  it("tell a suspend and a resume once each, however many notices announce them", () => {
    const { fake, heard } = bound();
    fake.send("suspend");
    fake.send("suspend");
    fake.send("resume");
    fake.send("resume");
    expect(heard).toEqual([
      { kind: "suspend", at: NOW },
      { kind: "resume", at: NOW },
    ]);
  });

  it("take the plugin's page going dark for a suspend the client did not announce", () => {
    const { heard, show } = bound();
    show(true);
    expect(heard).toEqual([]);
    show(false);
    show(true);
    expect(heard.map((event) => event.kind)).toEqual(["suspend", "resume"]);
  });

  it("tell a sleep once when the client and the page both announce it", () => {
    const { fake, heard, show } = bound();
    show(false);
    fake.send("suspend");
    fake.send("resume");
    show(true);
    expect(heard.map((event) => event.kind)).toEqual(["suspend", "resume"]);
  });

  it("never register for the user's activity, whose single listener stays whose it was", () => {
    const activity = vi.fn(() => ({ unregister: () => {} }));
    const fake = fakeClient();
    const steam = fake.scope.SteamClient;
    const scope = {
      ...fake.scope,
      SteamClient: { ...steam, WebChat: { RegisterForComputerActiveStateChange: activity } },
    };
    const { heard, show } = events(scope);
    show(false);
    show(true);
    expect(activity).not.toHaveBeenCalled();
    expect(heard.some((event) => event.kind === "idle" || event.kind === "active")).toBe(false);
  });

  it("keep telling the others when one listener throws", () => {
    const { fake, heard, port } = bound();
    port.subscribe(() => {
      throw new Error("listener");
    });
    const later: AppEvent[] = [];
    port.subscribe((event) => later.push(event));
    fake.send("suspend");
    expect([heard.length, later.length]).toEqual([1, 1]);
  });

  it("stop one listener by its answer, and everything at the stop", () => {
    const { fake, heard, off, stop, show } = bound();
    off();
    fake.send("suspend");
    expect(heard).toEqual([]);
    expect(fake.listening("lifetime") + fake.listening("suspend")).toBe(2);
    stop();
    for (const name of ["lifetime", "suspend", "resume"]) expect(fake.listening(name)).toBe(0);
    show(false);
    expect(heard).toEqual([]);
  });

  it("register nothing on a client without those notices", () => {
    const { off, stop } = events({});
    expect(() => [off(), stop()]).not.toThrow();
  });
});
