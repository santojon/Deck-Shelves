// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { clientClass } from "../../ports/home/classes";

const CARD = ["libraryItem", "LibraryItemBox"] as const;
const MEMBERS = ["LibraryItemBox", "Draggable"];

// The names the client gives a library item on the builds the client's reader knows.
const RECORDED = "._8yMpZzQWXLQ- {} .E6FHi-jyiIw- {}";

const loaderTable = (names: Record<string, string>) => ({
  findClassModule: (has: (table: unknown) => boolean) => (has(names) ? names : undefined),
});

// A page of its own for each case: what a page's reader found stays found.
const page = () => document.implementation.createHTMLDocument();

describe("a class of the client's", () => {
  it("comes from the client's reader once the page's sheets hold its names", () => {
    const shown = document;
    const sheet = shown.head.appendChild(shown.createElement("style"));
    sheet.append(RECORDED);
    const library = loaderTable({ LibraryItemBox: "other", Draggable: "drag" });
    expect(clientClass(shown, library, CARD, MEMBERS)).toBe("_8yMpZzQWXLQ-");
  });

  it("comes from the loader's table while the page does not hold them", () => {
    const library = loaderTable({ LibraryItemBox: "card", Draggable: "drag" });
    expect(clientClass(page(), library, CARD, MEMBERS)).toBe("card");
    expect(clientClass(undefined, library, CARD, MEMBERS)).toBe("card");
  });

  it("is missing where neither has it", () => {
    expect(clientClass(page(), undefined, CARD, MEMBERS)).toBeUndefined();
  });
});
