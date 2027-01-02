// @vitest-environment jsdom
import type { Host } from "@deck-shelves/core/integrations";
import { act } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEdition } from "../../edition";
import { bindDom } from "./client-dom";
import { fakeClient } from "./fake-client";
import { type FakeHome, fakeHome, loaderTree, TEXTS } from "./fake-home";
import { fakeLoader } from "./fake-loader";
import { stepped, until } from "./until";

// Verified on the device, so each card carries its compatibility mark.
const game = (appid: number, name: string, installed: boolean) => ({
  appid,
  display_name: name,
  app_type: 1,
  installed,
  steam_deck_compat_category: 3,
});

// Two rows of every game: the first in the place of the hidden recents row, with the hero's art,
// label and logo, a refresh card and a more card.
const SHELVES = [
  {
    id: "first",
    title: "First",
    enabled: true,
    source: { type: "tab", tab: "all" },
    sort: "random",
    gameInfoAbove: true,
    enableLogo: true,
    heroEnabled: true,
  },
  {
    id: "second",
    title: "Second",
    enabled: true,
    source: { type: "tab", tab: "all" },
    sort: "alphabetical",
    heroEnabled: true,
  },
];

let home: FakeHome;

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
  home = fakeHome();
});

afterEach(() => {
  home.close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

async function started(settings: Record<string, unknown> = {}, library = {}) {
  const fake = fakeLoader({
    settings: { enabled: true, hideRecents: true, shelves: SHELVES, ...settings },
    library,
  });
  const client = fakeClient({
    apps: [
      game(10, "Aurora Drift", true),
      game(20, "Brass Lantern", true),
      game(30, "Cinder", false),
    ],
    texts: TEXTS,
  });
  const scope: Host & Record<string, unknown> = {
    ...client.scope,
    SteamUIStore: home.store,
  };
  bindDom({ createPortal });
  const plugin = startEdition(fake.loader, scope);
  await until(stepped(fake.calls, "the core mounted the Home's area"));
  const tree = await loaderTree(fake.components);
  await until(stepped(fake.calls, "the Home's area was placed", "the Home's area is ready"));
  await home.frame();
  return {
    fake,
    tree,
    async stop() {
      await act(async () => plugin.onDismount());
      await tree.leave();
    },
  };
}

// The core's art for an app fails, address after address, until the card shows the name.
async function artless(appId: number) {
  const card = () => home.root()?.querySelector(`[data-appid="${appId}"]`);
  for (let tries = 0; tries < 40 && !card()?.hasAttribute("data-ds-no-art"); tries++) {
    await act(async () => void card()?.querySelector("img")?.dispatchEvent(new Event("error")));
  }
}

const SHEET = "#deck-shelves-themes";
const rulesIn = (page: Document) =>
  Array.from(
    (page.querySelector(SHEET) as HTMLStyleElement | null)?.sheet?.cssRules ?? [],
    (rule) => (rule as CSSStyleRule).selectorText,
  ).filter((selector): selector is string => !!selector);

const tilt = (method: string, direction: string) => ({
  "data-ds-theme-tilted-home": "true",
  "data-ds-theme-tilt-method": method,
  "data-ds-theme-tilt-direction": direction,
});

// Each theme, in the order its rules go: how its marks begin, and the marks to try them with.
const THEMES: readonly (readonly [string, string, readonly Record<string, string>[]])[] = [
  ["the Home held to the window's height", "data-ds-slh", [{ "data-ds-slh": "1" }]],
  ["the theme's side padding", "data-ds-centered", [{ "data-ds-centered": "1" }]],
  ["the large art in grey", "data-ds-obsidian", [{ "data-ds-obsidian": "1" }]],
  [
    "the client's focus mark taken off",
    "data-ds-theme-focus-round-compat",
    [{ "data-ds-theme-focus-round-compat": "true" }],
  ],
  [
    "the ring a theme with round corners asks for",
    "data-ds-round-ring",
    [{ "data-ds-round-ring": "round" }, { "data-ds-round-ring": "hidden" }],
  ],
  [
    "cards at an angle",
    "data-ds-theme-tilt",
    [
      tilt("skew", "one-way"),
      tilt("skew", "opposites"),
      tilt("3d", "one-way"),
      tilt("3d", "opposites"),
    ],
  ],
  ["the client's large-art layout", 'data-ds-theme-big-art="true"] ', [{ "data-ds-theme-big-art": "true" }]],
  [
    "the large art without its fade",
    "data-ds-theme-no-hero-gradient",
    [{ "data-ds-theme-no-hero-gradient": "true" }],
  ],
  [
    "the recents row as tall as the window",
    "data-ds-theme-hero-fullscreen",
    [{ "data-ds-theme-hero-fullscreen": "true" }],
  ],
  [
    "the names over the recents' cards hidden",
    "data-ds-theme-no-home-text",
    [{ "data-ds-theme-no-home-text": "true" }],
  ],
  [
    "the games that are not installed in grey",
    "data-ds-theme-gray-uninstalled",
    [{ "data-ds-theme-gray-uninstalled": "true" }],
  ],
  [
    "the box of a card without art",
    "data-ds-theme-clc",
    [{ "data-ds-theme-clc": "disable bgimg bg bold outline color" }],
  ],
];

const FOCUS_RING = "f0r";
const LIBRARY = { focusRingClasses: { FocusRing: FOCUS_RING } };

/** The plugin's Home with every part a rule reaches: a card with the focus, a card without art and
 *  the client's focus ring in the page. */
async function everyPart() {
  const plugin = await started({ forceThemeCss: true }, LIBRARY);
  await artless(20);
  home.root()?.querySelector('[data-appid="30"]')?.classList.add("sh-focus");
  home.page.body.append(Object.assign(home.page.createElement("div"), { className: FOCUS_RING }));
  return plugin;
}

// The marks on the area's root and on the page's root, as the binding puts them.
const marked = () => [home.root(), home.page.documentElement];

function mark(marks: Record<string, string>) {
  for (const [name, value] of Object.entries(marks)) {
    for (const el of marked()) el?.setAttribute(name, value);
  }
}

function unmark(marks: Record<string, string>) {
  for (const name of Object.keys(marks)) {
    for (const el of marked()) el?.removeAttribute(name);
  }
}

const finds = (selector: string) => home.page.querySelectorAll(selector).length > 0;

const rowOf = (id: string) => home.page.querySelector(`[data-shelfid="${id}"]`) as Element;
const partOf = (id: string, part: string) =>
  rowOf(id).querySelector(`[data-ds-part="${part}"]`) as Element;
const rise = (id: string) => styleOf(partOf(id, "hero"), "--ds-hero-rise");
const masked = (id: string) => styleOf(partOf(id, "hero"), "mask-image");
const styleOf = (el: Element, property: string) => getComputedStyle(el).getPropertyValue(property);

describe("the plugin's rules for the themes that style the Home", () => {
  it("go in the Home's page once, stay while the Home is built again, and leave with the plugin", async () => {
    const { stop } = await started();
    expect(home.page.querySelectorAll(SHEET)).toHaveLength(1);
    expect(rulesIn(home.page)[0]).toBe(":root");

    home.build();
    await until(() => expect(home.root()?.parentElement).toBe(home.box));
    expect(home.page.querySelectorAll(SHEET)).toHaveLength(1);

    await stop();
    expect(home.page.querySelector(SHEET)).toBeNull();
  });

  it.each(THEMES)(
    "for %s reach the core's rows and cards, and only with the marks",
    async (_, prefix, tries) => {
      const { stop } = await everyPart();
      const rules = rulesIn(home.page).filter((selector) => selector.includes(prefix));
      expect(rules.length).toBeGreaterThan(0);
      expect(rules.filter(finds)).toEqual([]);

      const found = new Set<string>();
      for (const marks of tries) {
        mark(marks);
        for (const selector of rules.filter(finds)) found.add(selector);
        unmark(marks);
      }
      expect(rules.filter((selector) => !found.has(selector))).toEqual([]);
      await stop();
    },
  );

  it("keep the order the themes' rules always had", async () => {
    const { stop } = await started({}, LIBRARY);
    const order = rulesIn(home.page)
      .map((selector) => THEMES.findIndex(([, prefix]) => selector.includes(prefix)))
      .filter((at) => at >= 0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(THEMES.length);
    await stop();
  });

  it("grey a library game that is not installed, and leave a store game outside the library as it is", async () => {
    const { stop } = await started();
    const gray = { "data-ds-theme-gray-uninstalled": "true" };
    const rules = rulesIn(home.page).filter((selector) => selector.includes("gray-uninstalled"));
    const art = '[data-appid="30"] [data-ds-part="card-art"]';
    mark(gray);
    const greys = () =>
      rules.some((rule) =>
        Array.from(home.page.querySelectorAll(rule)).includes(
          home.page.querySelector(art) as Element,
        ),
      );
    expect(greys()).toBe(true);
    for (const card of home.page.querySelectorAll('[data-appid="30"]'))
      card.setAttribute("data-ds-outside", "true");
    expect(greys()).toBe(false);
    await stop();
  });

  it("hide another plugin's badge only on the rows whose option hides it", async () => {
    const second = { ...SHELVES[1], hideNonSteamBadge: true };
    const { stop } = await started({ shelves: [SHELVES[0], second] });
    for (const card of home.page.querySelectorAll('[data-ds-card="game"]')) {
      card.append(Object.assign(home.page.createElement("span"), { className: "nonsteam-badge" }));
    }
    const [rule] = rulesIn(home.page).filter((selector) => selector.includes("nonsteam-badge"));
    const hidden = Array.from(home.page.querySelectorAll(rule ?? "none"), (badge) =>
      badge.closest("[data-shelfid]")?.getAttribute("data-shelfid"),
    );
    expect(new Set(hidden)).toEqual(new Set(["second"]));
    await stop();
  });

  it("in the client's large-art layout put the recents' row at the foot of its box, without its band", async () => {
    const { stop } = await started();
    const rules = Array.from(
      (home.page.querySelector(SHEET) as HTMLStyleElement).sheet?.cssRules ?? [],
    ) as CSSStyleRule[];
    const box = rules.find((rule) =>
      rule.selectorText?.endsWith('[data-ds-theme-big-art="true"] [data-ds-recents="true"]'),
    );
    expect(box?.style.getPropertyValue("display")).toBe("flex");
    expect(box?.style.getPropertyValue("flex-direction")).toBe("column");
    expect(box?.style.getPropertyValue("justify-content")).toBe("flex-end");
    expect(box?.style.getPropertyValue("padding-top")).toBe("0px");
    await stop();
  });

  it("without the large art's fade keep each shelf's art out of the one above", async () => {
    const { stop } = await started();
    expect([rise("first"), rise("second")]).toEqual(["56px", "170px"]);
    expect([masked("first"), masked("second")]).not.toContain("none");

    mark({ "data-ds-theme-no-hero-gradient": "true" });
    expect([rise("first"), rise("second")]).toEqual(["56px", "12px"]);
    expect([masked("first"), masked("second")]).toEqual(["none", "none"]);
    await stop();
  });

  it("without it leave the one art behind the whole Home whole to its foot", async () => {
    const { stop } = await started({ globalSingleHero: true });
    const art = home.page.querySelector('[data-ds-part="single-hero"]') as Element;
    expect(styleOf(art, "mask-image")).not.toBe("none");
    mark({ "data-ds-theme-no-hero-gradient": "true" });
    expect(styleOf(art, "mask-image")).toBe("none");
    await stop();
  });

  it("in the client's large-art layout start the next row, and its art, where the large art ends", async () => {
    const { stop } = await started();
    mark({ "data-ds-theme-big-art": "true" });
    const size = (el: Element, property: string) => Number.parseFloat(styleOf(el, property));
    const row = rowOf("first");
    const art = partOf("first", "hero");
    const foot = size(row, "height") + size(row, "border-bottom-width");
    expect(size(art, "top") + size(art, "height")).toBe(foot);
    expect(rise("second")).toBe("12px");
    expect(styleOf(rowOf("second"), "--ds-hero-top-mask")).toBe("linear-gradient(#000, #000)");
    await stop();
  });

  const FULLSCREEN = { "data-ds-theme-hero-fullscreen": "true" };

  it("with the recents row as tall as the window put the plugin's from the window's top to its foot", async () => {
    const { stop } = await started();
    mark(FULLSCREEN);
    const tall = `${home.page.defaultView?.innerHeight}px`;
    expect(styleOf(rowOf("first"), "height")).toBe(tall);
    expect(styleOf(rowOf("first"), "padding-top")).toBe("0px");
    expect(styleOf(rowOf("first"), "margin-top")).toBe("-56px");
    expect(styleOf(partOf("first", "hero"), "height")).toBe(tall);
    expect(styleOf(partOf("first", "hero"), "top")).toBe("0px");
    expect(rise("second")).toBe("12px");
    // Not forced, the rows keep their gap and the art its fade.
    expect(styleOf(rowOf("first"), "margin-bottom")).toBe("12px");
    expect(masked("first")).not.toBe("none");
    await stop();
  });

  it("with it and the themes forced leave no gap under a row, nor a fade on its art", async () => {
    const { stop } = await started({ forceThemeCss: true });
    mark(FULLSCREEN);
    expect(styleOf(rowOf("first"), "margin-bottom")).toBe("0px");
    expect(rise("second")).toBe("0px");
    expect(masked("first")).toBe("none");
    expect(masked("second")).not.toBe("none");
    await stop();
  });

  it("with it in the client's large-art layout keep that layout's measures", async () => {
    const { stop } = await started();
    const sizes = () =>
      [rowOf("first"), partOf("first", "hero")].flatMap((el) =>
        ["height", "top", "margin-top"].map((property) => styleOf(el, property)),
      );
    const large = { "data-ds-theme-big-art": "true" };
    mark(large);
    const alone = sizes();
    mark(FULLSCREEN);
    expect(sizes()).toEqual(alone);
    unmark(large);
    expect(sizes()).not.toEqual(alone);
    await stop();
  });

  it("with no names on the recents row hide the plugin's there, and no other's", async () => {
    const hidden = (id: string) => ["card-label", "hero-label"].map((part) => {
      const label = rowOf(id).querySelector(`[data-ds-part="${part}"]`);
      return label ? styleOf(label, "visibility") : undefined;
    });
    const { stop } = await started();
    expect(hidden("first")).not.toContain("hidden");
    mark({ "data-ds-theme-no-home-text": "true" });
    expect(hidden("first")).toEqual(["hidden", "hidden"]);
    expect(hidden("second")).not.toContain("hidden");
    await stop();
  });

  it("leave the new badge to the client's look", async () => {
    const { stop } = await started();
    const sheet = home.page.querySelector(SHEET)?.textContent ?? "";
    expect(sheet).not.toContain("--ds-new-badge");
    await stop();
  });

  it("give the compatibility marks the colours a theme gives the client's", async () => {
    const { stop } = await started();
    const sheet = home.page.querySelector(SHEET)?.textContent ?? "";
    for (const [part, theirs] of [
      ["device", "deck"],
      ["verified", "verified"],
      ["playable", "playable"],
      ["unsupported", "unsupported"],
      ["bg", "bg"],
    ]) {
      expect(sheet).toContain(`--ds-compat-${part}: var(--custom-compat-icons-${theirs});`);
    }
    await stop();
  });

  it("leave the client's focus ring alone when the loader's library has no name for it", async () => {
    const { stop } = await started();
    expect(rulesIn(home.page).filter((selector) => selector.startsWith("html"))).toEqual([]);
    await stop();
  });
});

describe("the rules for cards at an angle, each card in a box of its own in the row", () => {
  const cardsOf = (shelf: string) =>
    Array.from(
      home.page.querySelectorAll(`[data-shelfid="${shelf}"] [data-ds-part="row-cards"] [data-ds-card]`),
    );
  const reached = (rule: string | undefined) => Array.from(home.page.querySelectorAll(rule ?? "none"));
  const boxed = (card: Element) =>
    card.parentElement?.parentElement?.getAttribute("data-ds-part") === "row-cards";

  it.each(["skew", "3d"])(
    "turn the other way only the cards to the right of the focused one, tilted by %s",
    async (method) => {
      const { stop } = await started();
      const cards = cardsOf("second");
      expect(cards.length).toBeGreaterThanOrEqual(3);
      expect(cards.every(boxed)).toBe(true);
      cards[1]?.classList.add("sh-focus");
      mark(tilt(method, "opposites"));
      const after = rulesIn(home.page).filter(
        (selector) => selector.includes(`tilt-method="${method}"`) && selector.includes(" ~ "),
      );
      expect(after).toHaveLength(1);
      expect(reached(after[0])).toEqual(cards.slice(2));
      await stop();
    },
  );

  it("move in from the edge only the first card of each row", async () => {
    const { stop } = await started();
    mark(tilt("skew", "opposites"));
    const offset = rulesIn(home.page).filter((selector) => selector.includes(":first-child"));
    expect(offset).toHaveLength(1);
    const first = ["first", "second"].map((shelf) => cardsOf(shelf)[0]);
    expect(first.every(Boolean)).toBe(true);
    expect(reached(offset[0])).toEqual(first);
    await stop();
  });
});

describe("the theme marks the plugin puts on the Home", () => {
  it("go on the page's root too for the client's focus ring, and stay there until the plugin stops", async () => {
    home.page.documentElement.style.setProperty("--round-radius-size", "8px");
    const ring = home.page.createElement("style");
    ring.className = "css-loader-style";
    ring.textContent =
      ".focusring_blinker_a1_flangrande { animation: none; } .x { border-radius: calc(var(--round-radius-size) + 2px); }";
    home.page.head.append(ring);
    const { stop } = await started({}, LIBRARY);
    const page = home.page.documentElement;
    expect(page.getAttribute("data-ds-theme-focus-round-compat")).toBe("true");
    expect(page.getAttribute("data-ds-round-ring")).toBe("round");
    expect(page.hasAttribute("data-ds-round")).toBe(false);
    expect(home.root()?.getAttribute("data-ds-round")).toBe("1");

    // The ring is on every page of the client: its marks stay while the Home is away.
    const area = home.root();
    home.leave();
    await until(() => expect(area?.hasAttribute("data-ds-round")).toBe(false));
    expect(page.getAttribute("data-ds-round-ring")).toBe("round");

    await stop();
    expect(page.hasAttribute("data-ds-theme-focus-round-compat")).toBe(false);
    expect(page.hasAttribute("data-ds-round-ring")).toBe(false);
  });

  it("carry the colour a theme gives the client's headings and the page's background", async () => {
    const heading = home.recents.querySelector("h2") as HTMLElement;
    heading.style.color = "rgb(89, 191, 64)";
    home.box.style.backgroundColor = "rgb(20, 24, 30)";
    const { stop } = await started({ hideRecents: false });
    const root = home.root() as HTMLElement;
    expect(root.style.getPropertyValue("--ds-native-heading-color")).toBe("rgb(89, 191, 64)");
    expect(root.style.getPropertyValue("--sh-page-bg")).toBe("rgb(20, 24, 30)");
    await stop();
    expect(root.style.getPropertyValue("--ds-native-heading-color")).toBe("");
  });

  it("carry no heading colour while the client's headings are grey or white", async () => {
    (home.recents.querySelector("h2") as HTMLElement).style.color = "rgb(220, 222, 223)";
    const { stop } = await started({ hideRecents: false });
    expect(home.root()?.style.getPropertyValue("--ds-native-heading-color")).toBe("");
    await stop();
  });
});
