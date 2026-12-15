// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { clientClass } from "../../ports/home/classes";

const CARD = ["libraryItem", "LibraryItemBox"] as const;

// The names the client gives a library item on the builds the client's reader knows.
const RECORDED = "._8yMpZzQWXLQ- {} .E6FHi-jyiIw- {}";

// A page of its own for each case: what a page's reader found stays found.
const page = () => document.implementation.createHTMLDocument();

describe("a class of the client's", () => {
  it("comes from the client's reader once the page's sheets hold its names", () => {
    const shown = document;
    const sheet = shown.head.appendChild(shown.createElement("style"));
    sheet.append(RECORDED);
    expect(clientClass(shown, CARD)).toBe("_8yMpZzQWXLQ-");
  });

  it("is missing while the page does not hold them, or without a page", () => {
    expect(clientClass(page(), CARD)).toBeUndefined();
    expect(clientClass(undefined, CARD)).toBeUndefined();
  });
});
