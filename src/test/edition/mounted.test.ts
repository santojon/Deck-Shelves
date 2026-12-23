// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reader = vi.hoisted(() => ({ read: vi.fn(async () => ({})) }));
const noop = vi.hoisted(() => () => {});

vi.mock("@open-gaming-tools/steam", async (original) => ({
  ...(await original<typeof import("@open-gaming-tools/steam")>()),
  createClientUi: () => ({ map: {}, read: reader.read, subscribe: () => () => {} }),
  createClientPlaces: () => ({ quickAccess: null, read: async () => ({}), subscribe: () => noop }),
}));

import { bindings } from "../../ports";
import { fakeLoader, Focusable, quietLog } from "./fake-loader";

let inView: (seen: boolean) => void = () => {};
const FULL_LIBRARY = { Focusable, GamepadButton: {} };

beforeEach(() => {
  reader.read.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        inView = (seen) => tell([{ isIntersecting: seen }]);
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

async function shownPanel(library: Record<string, unknown>) {
  const bound = bindings(fakeLoader({ library }).loader, quietLog);
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(bound.panel.content));
  await act(async () => inView(true));
  return { bound, root };
}

describe("the client's mounted components", () => {
  it("are read each time the panel shows, and no more after the stop", async () => {
    const { bound, root } = await shownPanel(FULL_LIBRARY);
    expect(reader.read).toHaveBeenCalledTimes(1);
    await act(async () => inView(false));
    expect(reader.read).toHaveBeenCalledTimes(1);
    await act(async () => inView(true));
    expect(reader.read).toHaveBeenCalledTimes(2);
    bound.stop();
    await act(async () => inView(true));
    expect(reader.read).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
  });
});
