// @vitest-environment jsdom
import type { Host } from "@deck-shelves/core/integrations";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEdition } from "../../edition";
import { PREFIX } from "../../ports/storage";
import { fakeClient } from "./fake-client";
import { fakeLoader } from "./fake-loader";

const RECORDS = `${PREFIX}alerts-records-v1`;

const here = { clientid: "0", installed: true, display_status: 11 };
const there = { ...here, clientid: "42" };
const app = (appid: number, copies: object[]) => ({
  appid,
  display_name: `Game ${appid}`,
  app_type: 1,
  installed: true,
  per_client_data: copies,
});
const SETTINGS = {
  enabled: true,
  shelves: [
    {
      id: "installed",
      title: "Installed",
      enabled: true,
      source: { type: "filter", filter: { condition: { filter: "installed" } } },
    },
  ],
  alerts: [
    {
      id: "al_1",
      name: "Installed",
      target: { kind: "shelf", id: "installed" },
      leaving: true,
      enabled: true,
    },
  ],
};

type Account = {
  alerts: Record<string, { baseline: number[] }>;
  history: { kind: string; count: number }[];
};
const stored = () => JSON.parse(localStorage.getItem(RECORDS) ?? "{}");
const account = () => Object.values(stored())[0] as Account | undefined;

// 3.5.2 kept its records without their form, and counted a game on another device as here.
function keptBy352() {
  const [[key, { form: _, ...records }]] = Object.entries<Record<string, unknown>>(stored());
  localStorage.setItem(RECORDS, JSON.stringify({ [key]: records }));
}

async function settle(ms: number, clockAdvance = 1_000) {
  for (let left = ms; left > 0; left -= clockAdvance) {
    await act(async () => void (await vi.advanceTimersByTimeAsync(clockAdvance)));
    await crypto.subtle.digest("SHA-256", new Uint8Array(0));
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "info").mockImplementation(() => {});
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("an alert on the installed games", () => {
  it("tells nothing of a game that turns out to be on another device alone, and tells the next that leaves", async () => {
    // The records of 3.5.2, which counted all three here, then a start that finds one elsewhere.
    const session = (second: object[]) => {
      const client = fakeClient({
        apps: [app(10, [here]), app(20, second), app(30, [here])],
        account: "76561198000000042",
      });
      const fake = fakeLoader({ settings: SETTINGS });
      return { client, fake, plugin: startEdition(fake.loader, client.scope as Host) };
    };
    const first = session([here]);
    await settle(150_000);
    expect(account()?.alerts.al_1?.baseline).toEqual([10, 20, 30]);
    first.plugin.onDismount();
    await settle(5_000);
    keptBy352();

    const { client, fake, plugin } = session([there]);
    await settle(20 * 60_000, 10_000);
    expect(account()?.alerts.al_1?.baseline).toEqual([10, 30]);
    expect([account()?.history, fake.toasts]).toEqual([[], []]);

    client.apps.set(30, app(30, [{ clientid: "0", installed: false }]));
    client.send("overviews");
    await settle(20 * 60_000, 10_000);
    expect(account()?.history).toEqual([expect.objectContaining({ kind: "exit", count: 1 })]);
    plugin.onDismount();
  });
});
