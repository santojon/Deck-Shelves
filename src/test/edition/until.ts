// The tests' waits for what the plugin does later: until it shows, however long the machine takes.
import { act } from "react";
import { expect, vi } from "vitest";

type Calls = readonly { method: string; args?: Readonly<Record<string, unknown>> }[];

// Under a test's own ceiling, so that a wait that never ends fails with what it waited for.
const LIMIT_MS = 15_000;

/** One turn of the event loop inside React's act: what waited runs, and React draws. */
export const turn = () => act(async () => void (await new Promise((done) => setTimeout(done))));

/** Turn after turn until `holds` passes; past the limit its last failure is the test's. */
export const until = <T>(holds: () => T, timeout = LIMIT_MS): Promise<T> =>
  vi.waitFor(
    async () => {
      await turn();
      return holds();
    },
    { timeout, interval: 1 },
  );

// The steps of its start the plugin wrote in its log, as the backend got them.
const startSteps = (calls: Calls): string[] =>
  calls
    .filter((call) => call.method === "log_line")
    .map((call) => String(call.args?.text))
    .filter((text) => text.startsWith("start: "))
    .map((text) => text.slice("start: ".length).replace(/ \{.*$/, ""));

/** For `until`: the plugin's start got through each of these steps, whatever their order. */
export const stepped =
  (calls: Calls, ...steps: string[]) =>
  () =>
    expect(startSteps(calls)).toEqual(expect.arrayContaining(steps));
