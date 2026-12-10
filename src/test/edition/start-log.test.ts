import type { BackendPort } from "@deck-shelves/core";
import { describe, expect, it } from "vitest";
import { followedStart, packageVersion, startLog } from "../../ports/start-log";
import { quietLog } from "./fake-loader";

const backendSaying = (answer: () => Promise<unknown>): BackendPort => ({ call: () => answer() });

describe("the start's steps in the plugin's log", () => {
  it("times a later step when it is asked for and logs it once its fields come, the steps after it not waiting", () => {
    let now = 1000;
    const start = startLog(quietLog, () => now);
    const sent: unknown[] = [];
    start.through(async (_method, args) => sent.push(args?.text));
    const entered = start.later("the plugin's entry ran");
    now = 1011;
    start.stage("the bindings were made");
    now = 1040;
    entered({ version: "3.4.2-test.20261204T1351Z" });
    expect(sent).toEqual([
      'start: the bindings were made {"ms":11}',
      'start: the plugin\'s entry ran {"ms":0,"version":"3.4.2-test.20261204T1351Z"}',
    ]);
  });
});

describe("the edition's lines in the core's log", () => {
  it("reach it once given, the earlier ones first, and the core's own lines stay out", () => {
    const start = startLog(quietLog, () => 0);
    const kept: string[] = [];
    const book = { ...quietLog, info: (m: string) => kept.push(m), warn: (m: string) => kept.push(m) };
    start.stage("the bindings were made");
    start.log.warn("a port is missing");
    start.into(book);
    start.forCore.warn("from the core");
    start.stage("the core started");
    expect(kept).toEqual(["start: the bindings were made", "a port is missing", "start: the core started"]);
  });
});

describe("the version in the entry's line", () => {
  it("is the one the package says, else the bundle's", async () => {
    expect(await packageVersion(backendSaying(async () => "3.4.2-test.20261204T1351Z"), "3.4.2")).toBe(
      "3.4.2-test.20261204T1351Z",
    );
    expect(await packageVersion(backendSaying(async () => ""), "3.4.2")).toBe("3.4.2");
    expect(await packageVersion(backendSaying(() => Promise.reject(new Error("gone"))), "3.4.2")).toBe("3.4.2");
    expect(await packageVersion(undefined, "3.4.2")).toBe("3.4.2");
  });
});

describe("Safe Mode in the start's steps", () => {
  function safeModeOf(on: boolean) {
    let current = on;
    const heard = new Set<() => void>();
    return {
      ready: Promise.resolve(),
      current: () => current,
      fromBoots: () => current,
      marks: () => ["incomplete", "complete", "incomplete", "incomplete"],
      subscribe(listener: () => void) {
        heard.add(listener);
        return () => heard.delete(listener);
      },
      leave() {
        current = false;
        for (const listener of [...heard]) listener();
      },
    };
  }
  const steps = (on: boolean) => {
    const start = startLog(quietLog, () => 0);
    const sent: unknown[] = [];
    start.through(async (_method, args) => sent.push(args?.text));
    const safeMode = safeModeOf(on);
    const stop = followedStart({ safeMode }, start.stage);
    return { sent, safeMode, stop };
  };
  const BOOTS = '"boots":"incomplete complete incomplete incomplete"';

  it("logs the source and the boots while Safe Mode keeps the area off, then the leave", async () => {
    const { sent, safeMode } = steps(true);
    await Promise.resolve();
    safeMode.leave();
    expect(sent).toEqual([
      `start: Safe Mode keeps the Home's area off {"ms":0,"from":"boots",${BOOTS}}`,
      `start: Safe Mode was left, the Home's area mounts {"ms":0}`,
    ]);
  });

  it("logs nothing when Safe Mode is off, nor after the stop", async () => {
    const { sent } = steps(false);
    await Promise.resolve();
    expect(sent).toEqual([]);
    const stopped = steps(true);
    stopped.stop();
    await Promise.resolve();
    expect(stopped.sent).toEqual([]);
  });
});
