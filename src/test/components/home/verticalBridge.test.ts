// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const focused = vi.hoisted(() => [] as HTMLElement[]);
const disposers = vi.hoisted(() => [] as Array<() => void>);
vi.mock("../../../runtime/steamHost", () => ({ getPreferredSteamDocument: () => document }));
vi.mock("../../../runtime/logger", () => ({ logInfo: () => {} }));
vi.mock("../../../core/focusRestore", () => ({ focusElement: (el: HTMLElement) => { focused.push(el); return true; } }));
vi.mock("../../../runtime/runtimeDisposer", () => ({ registerDisposer: (fn: () => void) => { disposers.push(fn); } }));

import { installVerticalFocusBridge } from "../../../components/home/navPatches/verticalBridge";
import { focusedElement } from "../../../runtime/navFocus";
import { DIR_DOWN } from "../../../components/home/navPatches/constants";

const box = (el: HTMLElement, top: number, height: number) => {
  el.getBoundingClientRect = () => ({ left: 0, right: 100, top, bottom: top + height, width: 100, height, x: 0, y: top, toJSON() {} });
  Object.defineProperty(el, "offsetParent", { get: () => document.body, configurable: true });
};

function home() {
  const parent = document.createElement("div");
  const steamRow = document.createElement("div");
  const tile = document.createElement("div");
  tile.tabIndex = 0;
  steamRow.append(tile);
  const mount = document.createElement("div");
  mount.id = "deck-shelves-home-root";
  const card = document.createElement("div");
  card.className = "ds-card";
  card.tabIndex = 0;
  const inner = document.createElement("span");
  inner.tabIndex = 0;
  card.append(inner);
  mount.append(card);
  const tabs = document.createElement("div");
  const tab = document.createElement("div");
  tab.tabIndex = 0;
  tabs.append(tab);
  parent.append(steamRow, mount, tabs);
  document.body.append(parent);
  box(steamRow, 0, 200); box(tile, 100, 100); box(card, 260, 100); box(tab, 900, 30);
  return { mount, tile, card, inner, tab };
}

const pressDown = () => document.dispatchEvent(new CustomEvent("vgp_ondirection", { detail: { button: DIR_DOWN } }));
const nextFrame = () => vi.advanceTimersByTime(20);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "setTimeout"] });
  focused.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
  for (const dispose of disposers.splice(0)) dispose();
});

describe("the focused element of a document", () => {
  it("is the active element, and the focus class only while nothing is active", () => {
    const { tile, tab } = home();
    tab.classList.add("gpfocus");
    expect(focusedElement(document)).toBe(tab);
    tile.focus();
    expect(focusedElement(document)).toBe(tile);
  });
});

describe("a press down from Steam's row", () => {
  it("is left alone when Steam moved the nav focus onto a card", () => {
    const { mount, tile, card } = home();
    installVerticalFocusBridge(mount);
    tile.focus(); pressDown();
    card.focus(); card.classList.add("gpfocus"); nextFrame();
    expect(focused).toEqual([]);
  });

  it("takes the nav focus on the card the document's focus reached without it", () => {
    const { mount, tile, card, inner } = home();
    installVerticalFocusBridge(mount);
    tile.focus(); pressDown();
    inner.focus(); nextFrame();
    expect(focused).toEqual([card]);
  });

  it("goes to the first card when the focus stayed, or jumped past the shelves", () => {
    const { mount, tile, card, tab } = home();
    installVerticalFocusBridge(mount);
    tile.focus(); pressDown(); nextFrame();
    expect(focused).toEqual([card]);
    tile.focus(); pressDown(); tab.focus(); nextFrame();
    expect(focused).toEqual([card, card]);
  });

  it("starts from a tile that holds the focus without the focus class, while a stale class sits elsewhere", () => {
    const { mount, tile, card, tab } = home();
    tab.classList.add("gpfocus");
    installVerticalFocusBridge(mount);
    tile.focus(); pressDown(); nextFrame();
    expect(focused).toEqual([card]);
  });
});
