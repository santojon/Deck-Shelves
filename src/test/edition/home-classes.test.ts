// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { clientClass } from "../../ports/home/classes";

const CARD = ["libraryItem", "LibraryItemBox"] as const;

// A library item's class names, as the client's stylesheet holds them.
const ITEM_SHEET = "._8yMpZzQWXLQ- {} .E6FHi-jyiIw- {}";

// A page of its own for each case: the names read from a page are kept for it.
const page = () => document.implementation.createHTMLDocument();

describe("a class of the client's", () => {
  it("is read from the page's sheets once they hold its names", () => {
    const shown = document;
    const sheet = shown.head.appendChild(shown.createElement("style"));
    sheet.append(ITEM_SHEET);
    expect(clientClass(shown, CARD)).toBe("_8yMpZzQWXLQ-");
  });

  it("is missing while the page does not hold them, or without a page", () => {
    expect(clientClass(page(), CARD)).toBeUndefined();
    expect(clientClass(undefined, CARD)).toBeUndefined();
  });
});
