// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../runtime/homePatchRecents", () => ({ anchoredRecentsEl: () => null }));

import { homeCardHoldsFocus } from "../../../components/home/homeFocusNav";

function ourCard(): HTMLElement {
  const card = document.createElement("div");
  card.className = "ds-card";
  card.tabIndex = 0;
  document.body.appendChild(card);
  return card;
}

function steamRowTile(): HTMLElement {
  (globalThis as any).__DS_CLASS_MAP = { nativeShelfContainer: "native-shelf" };
  const row = document.createElement("div");
  row.className = "native-shelf";
  row.getBoundingClientRect = () => ({ top: 0, left: 0, right: 400, bottom: 200, width: 400, height: 200, x: 0, y: 0, toJSON() {} });
  const tile = document.createElement("a");
  tile.setAttribute("href", "/library/app/620");
  row.appendChild(tile);
  document.body.appendChild(row);
  return tile;
}

describe("the Home's first-focus check", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    delete (globalThis as any).__DS_CLASS_MAP;
  });

  it("is not met by one of our cards holding only the document's focus", () => {
    const card = ourCard();
    card.focus();
    expect(document.activeElement).toBe(card);
    expect(homeCardHoldsFocus(document)).toBe(false);
  });

  it("is met once one of our cards carries the focus class", () => {
    ourCard().classList.add("gpfocus");
    expect(homeCardHoldsFocus(document)).toBe(true);
  });

  it("is met by a tile of Steam's row that holds the document's focus without the class", () => {
    const tile = steamRowTile();
    tile.focus();
    expect(tile.classList.contains("gpfocus")).toBe(false);
    expect(homeCardHoldsFocus(document)).toBe(true);
  });

  it("is not met while nothing is focused", () => {
    ourCard();
    steamRowTile();
    expect(homeCardHoldsFocus(document)).toBe(false);
  });
});
