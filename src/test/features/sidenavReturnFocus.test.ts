// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const shared = vi.hoisted(() => ({ settings: null as any }));

vi.mock("../../core/focusRestore", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  focusElement: vi.fn(() => true),
}));
vi.mock("../../store/settingsStore", () => ({ getCurrentSettings: () => shared.settings, subscribeSettings: () => () => {} }));
vi.mock("../../runtime/closeOverlays", () => ({ closeAmbientOverlays: async () => {}, lockOverlay: () => {}, isOverlayLocked: () => false }));
vi.mock("../../components/home/mountUtils", async (importOriginal) => ({ ...(await importOriginal<object>()), isHomeRoute: () => true }));
vi.mock("../../runtime/steamHost", async (importOriginal) => ({ ...(await importOriginal<object>()), getPreferredSteamDocument: () => document }));
vi.mock("../../runtime/homePatchRecents", () => ({ anchoredRecentsEl: () => null }));
vi.mock("../../steam/usageTracking", () => ({ trackFeature: () => {} }));

import { ShelfSideNav } from "../../features/sidenav/ShelfSideNav";
import { dispatchHomeButtonDown } from "../../runtime/homeInputBus";
import { focusElement } from "../../core/focusRestore";

const L1 = 5;
let root: Root;

function homeCard(): HTMLElement {
  const shelf = document.createElement("div");
  shelf.className = "ds-shelf";
  shelf.setAttribute("data-shelfid", "a");
  const card = document.createElement("div");
  card.className = "ds-card";
  card.setAttribute("data-appid", "10");
  card.tabIndex = 0;
  shelf.appendChild(card);
  document.body.appendChild(shelf);
  return card;
}

async function pressTwice(button: number): Promise<void> {
  await act(async () => {
    dispatchHomeButtonDown({ detail: { button } });
    vi.advanceTimersByTime(100);
    dispatchHomeButtonDown({ detail: { button } });
  });
  await act(async () => { await vi.advanceTimersByTimeAsync(50); });
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  shared.settings = { enabled: true, sideNavEnabled: true, shelves: [{ id: "a", title: "A", enabled: true, hidden: false }], smartShelves: [] };
  const mount = document.createElement("div");
  document.body.appendChild(mount);
  root = createRoot(mount);
  await act(async () => { root.render(createElement(ShelfSideNav)); });
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.replaceChildren();
});

describe("side list, closing without a pick", () => {
  it("gives the focus back to the card that held it, also when the card only held the document's focus", async () => {
    const card = homeCard();
    card.focus();
    await pressTwice(L1);
    const overlay = document.querySelector<HTMLElement>(".ds-sidenav-overlay");
    expect(overlay).not.toBeNull();
    await act(async () => { overlay!.click(); });
    expect(document.querySelector(".ds-sidenav-overlay")).toBeNull();
    expect(focusElement).toHaveBeenLastCalledWith(card);
  });
});
