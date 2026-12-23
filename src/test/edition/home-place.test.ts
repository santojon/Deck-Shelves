// @vitest-environment jsdom
import { createClientTexts } from "@open-gaming-tools/steam";
import { afterEach, describe, expect, it } from "vitest";
import { labelsOf, sitsAt, spotIn } from "../../ports/home/place";
import { type FakeHome, fakeHome, TEXTS } from "./fake-home";

const ENGLISH: Record<string, string> = {
  "#LibraryHome_RecentGames": "Recent Games",
  "#HomeTab_WhatsNew": "What's New",
};

// The client's texts: the user's language, and English to fall back to.
const texts = createClientTexts({
  global: {
    LocalizationManager: {
      LocalizeString: (token: string) => (TEXTS as Record<string, string>)[token] ?? null,
      LocalizeStringFromFallback: (token: string) => ENGLISH[token] ?? token,
    },
  },
});
const labels = labelsOf(texts);

let open: FakeHome[] = [];
function home(options: Parameters<typeof fakeHome>[0] = {}) {
  const made = fakeHome(options);
  open.push(made);
  return made;
}
afterEach(() => {
  for (const made of open) made.close();
  open = [];
});

const overflowing = (el: HTMLElement) => {
  Object.defineProperty(el, "scrollHeight", { value: 900 });
  Object.defineProperty(el, "clientHeight", { value: 400 });
};

describe("the area's place on the Home", () => {
  it("is right after the block of the recents row, in the Home's scrolling box", () => {
    const h = home();
    expect(spotIn(h.page, undefined, labels)).toEqual({
      parent: h.box,
      before: h.tabs,
      recents: h.recents,
    });
  });

  it.each([
    ["the user's language", "Jogos recentes"],
    ["another case", "JOGOS RECENTES"],
    ["the language the client falls back to", "Recent Games"],
    ["the row of the client's large-art layout", "Jogo atual"],
  ])("knows the row by the client's own name for it, in %s", (_, label) => {
    const h = home({ label });
    expect(spotIn(h.page, undefined, labels)?.recents).toBe(h.recents);
  });

  it("takes the box that overflows before a nearer one that only could", () => {
    const h = home();
    const inner = h.grid.parentElement as HTMLElement;
    inner.style.overflowY = "auto";
    expect(spotIn(h.page, undefined, labels)?.parent).toBe(inner);
    overflowing(h.box);
    expect(spotIn(h.page, undefined, labels)?.parent).toBe(h.box);
  });

  it("takes the nearest box with more than the row's block when none scrolls", () => {
    const h = home();
    h.box.style.overflowY = "";
    expect(spotIn(h.page, undefined, labels)?.parent).toBe(h.recents);
  });

  it("never takes a box that is out of the layout", () => {
    const h = home();
    h.recents.style.display = "none";
    (h.grid.parentElement as HTMLElement).style.overflowY = "auto";
    expect(spotIn(h.page, undefined, labels)).toMatchObject({ parent: h.box, before: h.tabs });
  });

  it("skips a row of the plugin's own that carries the same name", () => {
    const h = home({ label: "Outra coisa" });
    const own = h.page.createElement("div");
    const shelf = own.appendChild(h.page.createElement("div"));
    shelf.setAttribute("aria-label", "Jogos recentes");
    h.box.append(own);
    expect(spotIn(h.page, own, labels)?.recents).toBeUndefined();
    expect(spotIn(h.page, undefined, labels)?.recents).toBe(own);
  });

  it("is before the block of the Home's tabs when no row carries the name", () => {
    const h = home({ label: "grid" });
    expect(spotIn(h.page, undefined, labels)).toEqual({ parent: h.box, before: h.tabs });
  });

  it("is nowhere in a page with neither the row nor the Home's tabs", () => {
    const h = home({ label: "grid" });
    h.tabs.remove();
    expect(spotIn(h.page, undefined, labels)).toBeUndefined();
    const library = h.page.createElement("div");
    library.setAttribute("role", "tablist");
    library.append("Instalados");
    h.box.append(h.page.createElement("div"), library);
    expect(spotIn(h.page, undefined, labels)).toBeUndefined();
  });

  it("is nowhere while the client has given no name", () => {
    const h = home();
    expect(spotIn(h.page, undefined, labelsOf(createClientTexts({ global: {} })))).toBeUndefined();
  });

  it("counts a root right after the row's block, or right before the tabs', as in place", () => {
    const h = home();
    const root = h.page.createElement("div");
    const spot = spotIn(h.page, root, labels);
    h.box.append(root);
    expect(spot && sitsAt(root, spot)).toBe(false);
    h.box.insertBefore(root, h.tabs);
    expect(spot && sitsAt(root, spot)).toBe(true);
    // Read again with the root there, the spot names the root itself as what comes next.
    const again = spotIn(h.page, root, labels);
    expect(again?.before).toBe(root);
    expect(again && sitsAt(root, again)).toBe(true);
  });
});
