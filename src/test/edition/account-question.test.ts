// @vitest-environment jsdom
// Whether the plugin asks whose settings the device holds, when an account first uses it here.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startEdition } from "../../edition";
import { fakeLoader } from "./fake-loader";
import { until } from "./until";

const QUESTION = "New Steam account on this device";
const OTHER = { owner: "00000000000000bb" };
const SHELF = { id: "a", title: "First", source: { type: "tab", tab: "all" } };

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(console, "info").mockImplementation(() => {});
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** The plugin started over `settings`, with an account signed in, until the account is known. */
async function started(settings: unknown) {
  const fake = fakeLoader({ settings });
  const scope: object = { App: { m_CurrentUser: { strSteamID: "76561198000000042" } } };
  const plugin = startEdition(fake.loader, scope);
  await vi.advanceTimersByTimeAsync(12_000);
  vi.useRealTimers();
  // With no dialogs of the client's, the panel draws the question.
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () => root.render(plugin.content));
  await until(() => expect(container.textContent).toContain("Enable shelves on Home"));
  const left = async () => {
    await act(async () => root.unmount());
    plugin.onDismount();
  };
  return { fake, container, left };
}

it.each([
  ["a new install", undefined],
  ["another account's settings with nothing in them", { accountSettings: OTHER }],
])("takes %s for the account, and asks nothing", async (_what, settings) => {
  const { fake, container, left } = await started(settings);
  const owner = expect.stringMatching(/^(?!0{14}bb)[0-9a-f]{16}$/);
  await until(() => expect(fake.written()).toMatchObject({ accountSettings: { owner } }));
  expect(container.textContent).not.toContain(QUESTION);
  await left();
});

it("asks where another account made shelves, and leaves them until the answer", async () => {
  const { fake, container, left } = await started({ shelves: [SHELF], accountSettings: OTHER });
  await until(() => expect(container.textContent).toContain(QUESTION));
  expect(fake.written()).toMatchObject({ shelves: [{ id: "a" }], accountSettings: OTHER });
  await left();
});
