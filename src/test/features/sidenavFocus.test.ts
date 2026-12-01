// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("../../core/focusRestore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../core/focusRestore")>();
  return { ...actual, focusElement: vi.fn(() => true), focusElementAuto: vi.fn(() => false) };
});

const anchor = vi.hoisted(() => ({ el: null as HTMLElement | null }));
vi.mock("../../runtime/homePatchRecents", () => ({ anchoredRecentsEl: () => anchor.el }));

import { findNativeRecentsEl, focusNativeRecentsFirstCard } from "../../features/sidenav/ShelfSideNav";
import { focusElement, focusElementAuto } from "../../core/focusRestore";

function nativeRecentsRow(): HTMLElement {
  (globalThis as any).__DS_CLASS_MAP = { nativeShelfContainer: "native-shelf" };
  const row = document.createElement("div");
  row.className = "native-shelf";
  row.getBoundingClientRect = () => ({ top: 0, left: 0, right: 400, bottom: 200, width: 400, height: 200, x: 0, y: 0, toJSON() {} });
  const card = document.createElement("a");
  card.setAttribute("href", "/library/app/620");
  row.appendChild(card);
  document.body.appendChild(row);
  return card;
}

describe("side nav — the native recents landing", () => {
  afterEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
    anchor.el = null;
    delete (globalThis as any).__DS_CLASS_MAP;
  });

  it("finds the row by the Home's own anchor on a client whose row classes are unknown", () => {
    const card = nativeRecentsRow();
    const row = card.parentElement as HTMLElement;
    row.className = "renamed-by-the-client";
    expect(findNativeRecentsEl(document)).toBeNull();
    anchor.el = row;
    expect(findNativeRecentsEl(document)).toBe(row);
    focusNativeRecentsFirstCard(document, false);
    expect(focusElement).toHaveBeenCalledWith(card);
  });

  it("does not take the anchored row while it is collapsed", () => {
    const row = nativeRecentsRow().parentElement as HTMLElement;
    row.className = "renamed-by-the-client";
    row.getBoundingClientRect = () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON() {} });
    anchor.el = row;
    expect(findNativeRecentsEl(document)).toBeNull();
  });

  it("the user's pick from the menu moves the focus even while the gate holds the Home", () => {
    const card = nativeRecentsRow();
    focusNativeRecentsFirstCard(document, false);
    expect(focusElement).toHaveBeenCalledWith(card);
    expect(focusElementAuto).not.toHaveBeenCalled();
  });

  it("the automatic landing goes through the gate", () => {
    const card = nativeRecentsRow();
    focusNativeRecentsFirstCard(document);
    expect(focusElementAuto).toHaveBeenCalledWith(card);
    expect(focusElement).not.toHaveBeenCalled();
  });
});
