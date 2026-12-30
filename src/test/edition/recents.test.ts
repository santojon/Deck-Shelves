// @vitest-environment jsdom
import type { RecentsContent, RecentsStatus } from "@deck-shelves/core";
import { act, createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoreStart } from "@deck-shelves/core/integrations";
import { armedWhileHeld, recentsPort } from "../../ports/recents";
import { quietLog } from "./fake-loader";
import { afterPatch, CLIENT_GAMES, clientHome, drawHome, fakeRouter, fakeScope } from "./fake-recents";

const CONTENT: RecentsContent = { appIds: [7, 8, 7, 9], title: "Backlog", largeFirstTile: true };
const CRASH = { error: new Error("Cannot read properties of undefined (reading 'values')") };

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.replaceChildren();
});

const settle = () => act(async () => {});

function provider(content: () => RecentsContent | undefined = () => CONTENT) {
  return { content: vi.fn(content), onTileFocus: vi.fn() };
}

/** A port over the stand-ins, its statuses and the client's Home. */
function world(options: { scope?: ReturnType<typeof fakeScope>; wrap?: unknown; home?: ReturnType<typeof clientHome> } = {}) {
  const router = fakeRouter();
  const scope = options.scope ?? fakeScope();
  const home = options.home ?? clientHome();
  const library = { afterPatch: "wrap" in options ? options.wrap : afterPatch };
  const bound = recentsPort({ routerHook: router, library, scope }, quietLog);
  const said: RecentsStatus[] = [];
  bound.port.statuses((status) => said.push(status));
  return { router, scope, home, said, ...bound, draw: () => drawHome(router, h(home.Home)) };
}

async function providing(made = world(), given = provider()) {
  expect(made.port.claim()).toBe(true);
  const end = made.port.provide(given);
  expect(typeof end).toBe("function");
  const drawn = await made.draw();
  await settle();
  return { ...made, drawn, given, end: end as () => void };
}

describe("the recents row's slot", () => {
  it("is held from the claim to the release, and the holder tells each change", () => {
    const { port } = world();
    const heard = vi.fn();
    port.holder.subscribe(heard);
    expect(port.holder.current()).toBe("none");
    expect(port.claim()).toBe(true);
    expect(port.claim()).toBe(true);
    expect(port.holder.current()).toBe("self");
    port.holder.release();
    expect(port.holder.current()).toBe("none");
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["without a helper that wraps", { wrap: undefined }],
    ["whose helper leaves the function as it was", { wrap: () => ({ unpatch() {} }) }],
    ["whose helper throws", { wrap: () => { throw new Error("no"); } }],
  ])("is held with the edition's own wrapper on a loader %s", (_, options) => {
    const { port } = world(options);
    expect(port.claim()).toBe(true);
  });

  it("wraps with the edition's own wrapper, the loader's helper left alone", async () => {
    const wrap = vi.fn(afterPatch);
    const { drawn } = await providing(world({ wrap }));
    expect(drawn.heading()).toBe("Backlog");
    expect(wrap).not.toHaveBeenCalled();
  });

  it("reads the loader's helper only where the edition's own wrapper does not wrap", async () => {
    const read = vi.fn(() => afterPatch);
    const library = Object.defineProperty({}, "afterPatch", { get: read });
    const from = { routerHook: fakeRouter(), library, scope: fakeScope() };
    expect(recentsPort(from, quietLog).port.claim()).toBe(true);
    expect(read).not.toHaveBeenCalled();
    vi.spyOn(Reflect, "set").mockReturnValue(false);
    const claimed = recentsPort(from, quietLog).port.claim();
    vi.restoreAllMocks();
    expect(claimed).toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("is unavailable on a loader without route patches", () => {
    const bound = recentsPort({ routerHook: {}, library: { afterPatch }, scope: fakeScope() }, quietLog);
    expect(bound.port.claim()).toBe("unavailable");
  });

  it("refuses a provision while it is not held", () => {
    const { port, router } = world();
    expect(port.provide(provider())).toBe("taken");
    expect(router.addPatch).not.toHaveBeenCalled();
  });

  it("is another's while a copy of the 3.4 line has the row, whose record is only read", () => {
    const record = { owner: { home() {}, row() {} }, shells: new Set(), slots: [] };
    const scope = fakeScope({ __ds_recentsRow: record });
    const { port } = world({ scope });
    const before = { ...record };
    expect(port.claim()).toBe("taken");
    expect(port.holder.current()).toBe("other");
    expect(record).toEqual(before);
    record.owner = undefined as never;
    expect(port.claim()).toBe(true);
  });
});

describe("the recents row with a provision", () => {
  it("shows the provided games once each, under the shelf's title, with a large first tile", async () => {
    const { drawn, said, router } = await providing();
    expect(router.addPatch).toHaveBeenCalledTimes(1);
    expect(drawn.games()).toEqual([7, 8, 9]);
    expect(drawn.heading()).toBe("Backlog");
    expect(drawn.featured()).toBe("true");
    expect(drawn.art()).toBe("7");
    expect(said).toEqual([{ kind: "applied" }]);
  });

  it("keeps the client's heading for an empty title", async () => {
    const { drawn } = await providing(world(), provider(() => ({ ...CONTENT, title: "" })));
    expect(drawn.heading()).toBe("Recent games");
  });

  it("leaves the client's row as it is while the provision has no content", async () => {
    const { drawn, said } = await providing(world(), provider(() => undefined));
    expect(drawn.games()).toEqual(CLIENT_GAMES);
    expect(drawn.heading()).toBe("Recent games");
    expect(said).toEqual([]);
  });

  it("draws the row again on request, and the client's games once the provision ends", async () => {
    let appIds = [7, 8];
    const { drawn, port, end } = await providing(world(), provider(() => ({ ...CONTENT, appIds })));
    appIds = [9];
    await act(async () => void expect(port.requestRender()).toBe(true));
    expect(drawn.games()).toEqual([9]);
    expect(drawn.art()).toBe("9");
    await act(async () => end());
    expect(drawn.games()).toEqual(CLIENT_GAMES);
    expect(port.requestRender()).toBe(false);
  });

  it("tells which of the shown games took the focus, after the client's own callback", async () => {
    const { drawn, given, home } = await providing();
    const tile = drawn.container.querySelectorAll("li")[1] as HTMLElement;
    await act(async () => tile.focus());
    expect(home.focused).toHaveBeenCalledWith(1);
    expect(given.onTileFocus).toHaveBeenCalledWith(8);
  });

  it("is failed after ten renders running that miss the row's list, and not after nine", async () => {
    const made = world({ home: clientHome({ withoutList: true }) });
    const { port, said, drawn } = await providing(made);
    // The first was the Home's own drawing.
    for (let render = 2; render < 10; render += 1) await act(async () => void port.requestRender());
    await settle();
    expect(said).toEqual([]);
    await act(async () => void port.requestRender());
    await settle();
    expect(said).toEqual([{ kind: "failed", detail: expect.stringContaining("tile list") }]);
    expect(drawn.games()).toEqual([]);
  });

  it("is failed at once when its content cannot be read during a render", async () => {
    const throwing = provider(() => {
      throw new Error("no shelf");
    });
    const { said, drawn } = await providing(world(), throwing);
    expect(said).toEqual([{ kind: "failed", detail: "no shelf" }]);
    expect(drawn.games()).toEqual(CLIENT_GAMES);
  });

  it("is failed by five of the client's crashes within ten seconds, counted only once it shows", async () => {
    const scope = fakeScope();
    const { said, port } = await providing(world({ scope }));
    for (let crash = 0; crash < 4; crash += 1) scope.fail("error", CRASH);
    scope.fail("unhandledrejection", { reason: new Error("unrelated") });
    await settle();
    expect(said).toEqual([{ kind: "applied" }]);
    scope.fail("unhandledrejection", { reason: CRASH.error });
    await settle();
    expect(said.at(-1)).toMatchObject({ kind: "failed", detail: expect.stringContaining("values") });
    expect(port.requestRender()).toBe(false);
  });

  it("is told taken at the next render once a copy of the 3.4 line has the row", async () => {
    const scope = fakeScope();
    const { port, said, drawn } = await providing(world({ scope }));
    const holders = vi.fn();
    port.holder.subscribe(holders);
    Object.assign(scope, { __ds_recentsRow: { owner: {} } });
    await act(async () => void port.requestRender());
    await settle();
    expect(said.at(-1)).toEqual({ kind: "taken" });
    expect(port.holder.current()).toBe("other");
    expect(holders).toHaveBeenCalled();
    expect(drawn.games()).toEqual(CLIENT_GAMES);
  });

  it("reaches the Home through a loader's own component around the client's", async () => {
    const made = world();
    made.port.claim();
    made.port.provide(provider());
    const { Home } = made.home;
    const drawn = await drawHome(made.router, h(function LoaderRoute() {
      return h(Home);
    }));
    expect(drawn.games()).toEqual([7, 8, 9]);
  });
});

describe("the recents row given back", () => {
  it("takes the route patch, the wrappers and the error listeners off at the release", async () => {
    const scope = fakeScope();
    const { port, home, router, drawn } = await providing(world({ scope }));
    expect(home.Home.type).not.toBe(home.homeInner);
    expect(scope.listening()).toBe(2);
    await act(async () => port.holder.release());
    expect(router.patches.size).toBe(0);
    expect(home.Home.type).toBe(home.homeInner);
    expect(home.Row.type).toBe(home.rowInner);
    expect(scope.listening()).toBe(0);
    expect(drawn.games()).toEqual(CLIENT_GAMES);
  });

  it("takes everything off when the bindings stop, and a second stop does nothing", async () => {
    const { stop, home, router } = await providing();
    stop();
    stop();
    expect(router.patches.size).toBe(0);
    expect(home.Row.type).toBe(home.rowInner);
  });

  it("is a newer copy's once it provides: the older draws nothing more and leaves it the wrappers", async () => {
    const scope = fakeScope();
    const home = clientHome();
    const older = await providing(world({ scope, home }));
    const newer = world({ scope, home });
    newer.port.claim();
    newer.port.provide(provider(() => ({ ...CONTENT, appIds: [5] })));
    const drawn = await newer.draw();
    expect(drawn.games()).toEqual([5]);
    expect(older.port.requestRender()).toBe(false);
    await act(async () => older.port.holder.release());
    expect(home.Row.type).not.toBe(home.rowInner);
    await act(async () => newer.port.holder.release());
    expect(home.Row.type).toBe(home.rowInner);
    expect(home.Home.type).toBe(home.homeInner);
  });
});

describe("the recents row's patch from the start", () => {
  it("is in place once armed, and leaves the row as the client draws it until a provision", async () => {
    const made = world();
    made.arm(true);
    expect(made.router.addPatch).toHaveBeenCalledTimes(1);
    const drawn = await made.draw();
    expect(drawn.games()).toEqual(CLIENT_GAMES);
    expect(made.home.Row.type).not.toBe(made.home.rowInner);
    made.port.claim();
    made.port.provide(provider());
    await act(async () => void expect(made.port.requestRender()).toBe(true));
    expect(drawn.games()).toEqual([7, 8, 9]);
  });

  it("stays through a release while armed, and goes once disarmed", async () => {
    const { port, arm, router, home } = await providing();
    arm(true);
    await act(async () => port.holder.release());
    expect(router.patches.size).toBe(1);
    await act(async () => arm(false));
    expect(router.patches.size).toBe(0);
    expect(home.Home.type).toBe(home.homeInner);
  });
});

/** A started copy whose holding of the row and Safe Mode a test changes. */
function started(holds = true, safe = false) {
  const copies = new Set<() => void>();
  const modes = new Set<() => void>();
  const state = { holds, safe };
  const listen = (set: Set<() => void>) => (listener: () => void) => {
    set.add(listener);
    return () => void set.delete(listener);
  };
  const start = {
    copies: { holds: () => state.holds, subscribe: listen(copies) },
    features: {
      safeMode: { ready: Promise.resolve(), current: () => state.safe, subscribe: listen(modes) },
    },
  };
  const tell = (set: Set<() => void>) => {
    for (const listener of [...set]) listener();
  };
  return {
    start: start as unknown as CoreStart,
    state,
    copiesChanged: () => tell(copies),
    modeChanged: () => tell(modes),
  };
}

describe("arming the patch while the copy holds the row", () => {
  it("arms it at once, and disarms it when the copy stops holding the row or Safe Mode comes on", async () => {
    const copy = started();
    const arm = vi.fn();
    armedWhileHeld(copy.start, arm);
    await settle();
    expect(arm).toHaveBeenLastCalledWith(true);
    copy.state.holds = false;
    copy.copiesChanged();
    expect(arm).toHaveBeenLastCalledWith(false);
    copy.state.holds = true;
    copy.state.safe = true;
    copy.modeChanged();
    expect(arm).toHaveBeenLastCalledWith(false);
  });

  it("never arms it in Safe Mode known once the boots are read", async () => {
    const arm = vi.fn();
    armedWhileHeld(started(true, true).start, arm);
    await settle();
    expect(arm).not.toHaveBeenCalledWith(true);
  });

  it("arms it in the same activation once Safe Mode is left", async () => {
    const copy = started(true, true);
    const arm = vi.fn();
    armedWhileHeld(copy.start, arm);
    await settle();
    copy.state.safe = false;
    copy.modeChanged();
    expect(arm).toHaveBeenLastCalledWith(true);
  });

  it("disarms it at the end, and nothing arms it afterwards", async () => {
    const copy = started();
    const arm = vi.fn();
    const stop = armedWhileHeld(copy.start, arm);
    stop();
    await settle();
    copy.copiesChanged();
    expect(arm.mock.calls).toEqual([[false]]);
  });
});
