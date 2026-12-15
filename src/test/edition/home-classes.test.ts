// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { clientClass } from "../../ports/home/classes";

const CARD = ["libraryItem", "LibraryItemBox"] as const;
const MEMBERS = ["LibraryItemBox", "Draggable"];
const NO_LIBRARY = undefined;

// A loader's library whose class lookup answers the table that names every member asked for.
const loaderTable = (names: Record<string, string>) => ({
  findClassModule: (has: (table: unknown) => boolean) => (has(names) ? names : undefined),
});

// A library item's class names, as the client's stylesheet holds them.
const ITEM_SHEET = "._8yMpZzQWXLQ- {} .E6FHi-jyiIw- {}";

// A page of its own for each case: the names read from a page are kept for it.
const page = () => document.implementation.createHTMLDocument();

describe("a class of the client's", () => {
  it("is read from the page's sheets once they hold its names", () => {
    const shown = document;
    const sheet = shown.head.appendChild(shown.createElement("style"));
    sheet.append(ITEM_SHEET);
    expect(clientClass(shown, NO_LIBRARY, CARD, MEMBERS)).toBe("_8yMpZzQWXLQ-");
  });

  it("is the page's before the loader's table", () => {
    const library = loaderTable({ LibraryItemBox: "other", Draggable: "drag" });
    expect(clientClass(document, library, CARD, MEMBERS)).toBe("_8yMpZzQWXLQ-");
  });

  it("comes from the loader's table while the page does not hold them", () => {
    const library = loaderTable({ LibraryItemBox: "card", Draggable: "drag" });
    expect(clientClass(page(), library, CARD, MEMBERS)).toBe("card");
    expect(clientClass(undefined, library, CARD, MEMBERS)).toBe("card");
  });

  it("is missing while neither the page nor the loader has them, or without a page", () => {
    expect(clientClass(page(), NO_LIBRARY, CARD, MEMBERS)).toBeUndefined();
    expect(clientClass(undefined, NO_LIBRARY, CARD, MEMBERS)).toBeUndefined();
  });
});
