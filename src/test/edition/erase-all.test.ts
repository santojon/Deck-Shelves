// @vitest-environment jsdom
// What the edition keeps of its own in the renderer's storage, once the user erases or resets all.
import { type Host, startCore } from "@deck-shelves/core/integrations";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bindings } from "../../ports";
import { keepMeasures, keptMeasures } from "../../ports/home/card-measures";
import { fakeClient } from "./fake-client";
import { fakeLoader, quietLog } from "./fake-loader";

const SIZE = { vw: 854, vh: 534, dpr: 1.5 };
const MEASURES = { width: 134, height: 201, gap: 12 };
const EARLIER = "ds-cardsize";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

/** The core over the edition's bindings on a device that kept its cards' measures. */
async function started(erased: () => unknown) {
  keepMeasures(localStorage, SIZE, MEASURES);
  localStorage.setItem(EARLIER, "{}");
  const { loader } = fakeLoader({
    settings: { enabled: true, shelves: [] },
    methods: { erase_all_data: erased },
  });
  const scope: Host & Record<string, unknown> = { ...fakeClient({ account: "1" }).scope };
  const bound = bindings(loader, quietLog, scope);
  const core = startCore(bound.ports, { host: scope, pluginVersion: "3.5.0", log: quietLog });
  await vi.waitFor(() => expect(core.features?.store.current()?.enabled).toBe(true));
  return {
    features: core.features,
    async stop() {
      await core.teardown();
      bound.stop();
    },
  };
}

const kept = () => keptMeasures(localStorage, SIZE);

it("erases the cards' measures with all the rest, and leaves the 3.4 line's record", async () => {
  const { features, stop } = await started(() => ({ ok: true }));
  expect(await features?.eraseAll()).toBe(true);
  expect(kept()).toBeUndefined();
  expect(localStorage.getItem(EARLIER)).toBe("{}");
  await stop();
});

it.each([
  ["refuses", () => ({ ok: false })],
  ["says nothing", () => undefined],
  [
    "fails",
    () => {
      throw new Error("the folder could not be read");
    },
  ],
])("keeps the cards' measures when the backend %s", async (_, erased) => {
  const { features, stop } = await started(erased);
  expect(await features?.eraseAll()).not.toBe(true);
  expect(kept()).toEqual(MEASURES);
  await stop();
});

it("keeps the cards' measures on a reset, which is of the settings", async () => {
  const erased = vi.fn(() => ({ ok: true }));
  const { features, stop } = await started(erased);
  expect(await features?.resetAll()).toBe(true);
  expect(erased).not.toHaveBeenCalled();
  expect(kept()).toEqual(MEASURES);
  await stop();
});
