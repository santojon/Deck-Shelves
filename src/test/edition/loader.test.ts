import { beforeEach, describe, expect, it, vi } from "vitest";

const seam = vi.hoisted(() => ({
  library: {} as Record<string, unknown>,
  call: vi.fn(async (..._args: unknown[]) => "answer"),
  toast: vi.fn((_toast: unknown) => true),
  pick: async () => "/home/deck/Pictures/a.png",
}));

vi.mock("../../runtime/host/decky", () => ({
  lentLibrary: () => seam.library,
  routerHookOf: (api: unknown) =>
    (api as { routerHook?: unknown } | undefined)?.routerHook ?? seam.library.routerHook,
  call: seam.call,
  lentToast: seam.toast,
  lentPick: seam.pick,
}));

import { loaderOf } from "../../ports/loader";

beforeEach(() => {
  seam.library = {};
  seam.call.mockClear();
});

describe("the loader, as the seam hands it over", () => {
  it("takes the router hook the entry was called with, else the library's", () => {
    const given = { addRoute() {} };
    const fromLibrary = { removeRoute() {} };
    seam.library = { routerHook: fromLibrary };
    expect(loaderOf({ routerHook: given }).routerHook).toBe(given);
    expect(loaderOf(undefined).routerHook).toBe(fromLibrary);
    seam.library = {};
    expect(loaderOf({}).routerHook).toBeUndefined();
  });

  it("lends the library, the toaster and the picker as they are, for the bindings to take last", () => {
    seam.library = { Focusable: () => null };
    const { lent } = loaderOf(undefined);
    expect(lent.library).toBe(seam.library);
    expect(lent.toast).toBe(seam.toast);
    expect(lent.pick).toBe(seam.pick);
  });

  it("calls with one object of arguments, or with none at all", async () => {
    const loader = loaderOf(undefined);
    expect(await loader.call("set_settings", { settings: {} })).toBe("answer");
    await loader.call("get_settings");
    expect(seam.call.mock.calls).toEqual([["set_settings", { settings: {} }], ["get_settings"]]);
  });
});
