import type { CopyState } from "@deck-shelves/core";
import { describe, expect, it, vi } from "vitest";
import { coexistencePort } from "../../ports/coexistence";
import { instanceRecord } from "../../ports/instances";
import { quietLog } from "./fake-loader";

const INSTANCES = "__DECK_SHELVES_INSTANCES__";
const ME: CopyState = { edition: "standalone", version: "3.5.0", acts: true, state: "active" };
const EARLIER = { edition: "", acts: true, line: "earlier", state: "active" };

const portOver = (scope: object) => coexistencePort(scope, instanceRecord(scope), quietLog);
const turn = () => new Promise<void>((done) => queueMicrotask(done));

describe("the other copies of the plugin", () => {
  it("are the copies of this line that publish in the core's registry, never this one", () => {
    const scope = {};
    const mine = portOver(scope);
    const other = portOver(scope);
    const withdraw = mine.publish(ME);
    expect(other.others()).toEqual([ME]);
    expect(mine.others()).toEqual([]);
    withdraw();
    expect(other.others()).toEqual([]);
  });

  it("hold a running copy of the 3.4 line, acting and active, with its version when it says one", () => {
    const scope = {
      [INSTANCES]: { decky: { dispose() {} }, another: { dispose() {}, version: "3.4.1" } },
    };
    expect(portOver(scope).others()).toEqual([
      { ...EARLIER, version: "" },
      { ...EARLIER, version: "3.4.1" },
    ]);
  });

  it("leave out this line's entries, the copy this one disposed and what is no copy", () => {
    const scope = {
      [INSTANCES]: {
        decky: { dispose() {} },
        another: { dispose() {}, line: "core", version: "3.5.0" },
        broken: { version: "3.4.0" },
      },
    };
    const record = instanceRecord(scope);
    record.disposeEarlier(quietLog);
    expect(coexistencePort(scope, record, quietLog).others()).toEqual([]);
  });

  it("are told when a 3.4 copy arrives or leaves, at the read that finds it, until unsubscribed", async () => {
    const record: Record<string, unknown> = {};
    const port = portOver({ [INSTANCES]: record });
    const heard = vi.fn();
    const stop = port.subscribe(heard);
    record.another = { dispose() {} };
    expect(port.others()).toHaveLength(1);
    expect(heard).not.toHaveBeenCalled();
    await turn();
    expect(heard).toHaveBeenCalledTimes(1);
    delete record.another;
    port.others();
    await turn();
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    record.another = { dispose() {} };
    port.others();
    await turn();
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("write nothing in the record of copies", () => {
    const entry = { dispose() {} };
    const scope = { [INSTANCES]: { another: entry } };
    const port = portOver(scope);
    port.subscribe(() => {})();
    port.publish(ME)();
    port.others();
    expect(scope[INSTANCES]).toEqual({ another: entry });
    expect(Object.keys(entry)).toEqual(["dispose"]);
  });
});

describe("the record of copies", () => {
  it("keeps this copy's dispose under the loader's key, marked as this line's, beside the others", () => {
    const another = { dispose() {} };
    const scope: Record<string, Record<string, unknown>> = { [INSTANCES]: { another } };
    const dispose = () => {};
    instanceRecord(scope).keep(dispose, "3.5.0");
    expect(scope[INSTANCES]).toEqual({ another, decky: { dispose, line: "core", version: "3.5.0" } });
  });

  it("starts the record on a client that has none", () => {
    const scope: Record<string, unknown> = {};
    const dispose = () => {};
    instanceRecord(scope).keep(dispose, "3.5.0");
    expect(scope[INSTANCES]).toEqual({ decky: { dispose, line: "core", version: "3.5.0" } });
  });

  it("runs the dispose under the loader's key, whichever line it is of, and goes on when it throws", () => {
    const warned = vi.fn();
    const scope = {
      [INSTANCES]: {
        decky: {
          dispose() {
            throw new Error("gone");
          },
        },
      },
    };
    instanceRecord(scope).disposeEarlier({ ...quietLog, warn: warned });
    expect(warned).toHaveBeenCalledTimes(1);
  });
});
