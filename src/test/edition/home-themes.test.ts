// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { THEME_MARKS, themeMarks } from "../../ports/home/themes";
import { type FakeHome, fakeHome } from "./fake-home";
import { quietLog } from "./fake-loader";

// The names the class reader gives the row's classes on the client in use.
const client = vi.hoisted(() => ({ row: {} as Record<string, string> }));

vi.mock("@open-gaming-tools/steam", async (original) => ({
  ...(await original<object>()),
  createClientClasses: () => ({
    className: (group: string, key: string) => (group === "gameRow" ? client.row[key] : undefined),
  }),
}));

let open: FakeHome[] = [];
afterEach(() => {
  for (const home of open) home.close();
  open = [];
  client.row = {};
});

/** A sheet as the theme loader puts one in the page. */
function sheet(page: Document, css: string) {
  const made = page.createElement("style");
  made.className = "css-loader-style";
  made.textContent = css;
  page.head.append(made);
  return made;
}

/** A root in a page that holds the sheets and the variables given. */
function themed(css: string[] = [], variables: Record<string, string> = {}) {
  const home = fakeHome();
  open.push(home);
  for (const text of css) sheet(home.page, text);
  for (const [name, value] of Object.entries(variables))
    home.page.documentElement.style.setProperty(name, value);
  const root = home.box.appendChild(home.page.createElement("div"));
  return { home, root };
}

const marksOf = (root: HTMLElement) =>
  Object.fromEntries(
    THEME_MARKS.filter((mark) => root.hasAttribute(mark)).map((mark) => [
      mark,
      root.getAttribute(mark),
    ]),
  );

/** The marks a page's themes put on a root; `library` names the client's classes. */
function read(css: string[] = [], variables: Record<string, string> = {}, library: unknown = {}) {
  const { root } = themed(css, variables);
  themeMarks(library, quietLog).on(root);
  return marksOf(root);
}

/** A library that knows one table of the client's classes. */
const tableOf = (table: Record<string, string>) => ({
  findClassModule: (has: (t: unknown) => boolean) => (has(table) ? table : undefined),
});

const settle = () => new Promise((done) => setTimeout(done, 0));

describe("the marks of the themes that style the Home", () => {
  it("are none on a Home no theme styles", () => {
    expect(read()).toEqual({});
    expect(read([".unrelated { color: red; }"])).toEqual({});
  });

  it("tell the client's own large-art layout", () => {
    const { home, root } = themed();
    home.box.classList.add("BigArtMode");
    themeMarks({}, quietLog).on(root);
    expect(marksOf(root)).toEqual({ "data-ds-theme-big-art": "true" });
  });

  it.each([
    [
      "a skew, all cards one way",
      ".card { transform: skew(var(--ren-tilt-angle)); }",
      "skew",
      "one-way",
    ],
    [
      "a turn in depth",
      ".card { transform: perspective(600px) rotateY(var(--ren-tilt-angle)); }",
      "3d",
      "one-way",
    ],
    [
      "the focused card against the others",
      ".row > div.gpfocuswithin ~ div { transform: skew(calc(-1 * var(--ren-tilt-angle))); }",
      "skew",
      "opposites",
    ],
  ])("tell cards drawn at an angle by %s", (_, rule, method, direction) => {
    expect(read([`:root { --ren-tilt-angle: -5deg; } ${rule}`])).toEqual({
      "data-ds-theme-tilted-home": "true",
      "data-ds-theme-tilt-method": method,
      "data-ds-theme-tilt-direction": direction,
    });
  });

  it("tell a theme that takes the fade off the large art behind the recents row", () => {
    const mark = { "data-ds-theme-no-hero-gradient": "true" };
    const box = ".gamepadhomerecentgames_RecentGamesBackgroundContainer_3x";
    expect(read([`${box} { mask-image: none !important; }`])).toEqual(mark);
    expect(read([`${box} { -webkit-mask-image: none; }`])).toEqual(mark);
    expect(read([`${box} { mask-image: linear-gradient(#000, transparent); }`])).toEqual({});
    // The art lit up, its fade kept.
    const lit = `${box} { filter: brightness(100%); mask-image: linear-gradient(#000, transparent); }`;
    expect(read([lit])).toEqual({});

    // By the name the running client gives the box.
    const library = tableOf({
      RecentGamesBackgroundContainer: "h4r",
      RecentGamesBackgroundImages: "h5i",
    });
    expect(read([".h5i { mask-image: none; }"], {}, library)).toEqual(mark);
    expect(read([".h5i { mask-image: none; }"])).toEqual({});
  });

  it("tell a theme that draws the recents row or its large art as tall as the window", () => {
    const mark = { "data-ds-theme-hero-fullscreen": "true" };
    const row = ".gamepadhomerecentgames_RecentGamesInnerContainer_3x";
    expect(read([`${row} { height: 100vh !important; }`])).toEqual(mark);
    expect(read([".gamepadhomerecentgames_RecentGamesBackgroundImages_4y { height: 100vh; }"])).toEqual(mark);
    expect(read([`${row} { height: 50vh; }`])).toEqual({});
    expect(read([`${row} { min-height: 100vh; max-height: 100vh; }`])).toEqual({});

    const library = tableOf({
      RecentGamesInnerContainer: "r3c",
      RecentGamesBackgroundContainer: "h4r",
      RecentGamesBackgroundImages: "h5i",
    });
    expect(read([".r3c { height: 100vh; }"], {}, library)).toEqual(mark);
    expect(read([".r3c { height: 100vh; }"])).toEqual({});
  });

  it("tell a theme that hides the names over the recents' cards", () => {
    const mark = { "data-ds-theme-no-home-text": "true" };
    const label = ".basicgamecarousel_CarouselGameLabel_2z";
    expect(read([`${label} { visibility: hidden !important; }`])).toEqual(mark);
    expect(read([`${label} { color: red; }`])).toEqual({});
    expect(read([`${label} { backface-visibility: hidden; }`])).toEqual({});
    client.row = { CarouselGameLabel: "l4b" };
    expect(read([".l4b { visibility: hidden; }"])).toEqual(mark);
  });

  it("tell a theme that grays the games that are not installed", () => {
    expect(read([":root { --uninstalled-grayscale: 100%; }"])).toEqual({
      "data-ds-theme-gray-uninstalled": "true",
    });
  });

  it.each([
    ".focusring_blinker_x1_flangrande { animation: none; }",
    ".appportrait_blinker_x1-flangrande { animation: none; }",
  ])("tell a theme that takes the client's focus mark off", (css) => {
    expect(read([css])).toEqual({ "data-ds-theme-focus-round-compat": "true" });
  });

  it("tell a theme by the name the running client gives the class its sheet styles", () => {
    expect(read([".t3y { display: none; }"])).toEqual({});
    client.row = { TextBoxCarouselContents: "t3y" };
    expect(read([".t3y { display: none; }"])).toEqual({ "data-ds-theme-clc": "disable" });
    expect(read([".t3y { color: red; } .other { display: none; }"])).toEqual({});
  });

  it("tell what a theme does to the box of a card without art, one word for each option", () => {
    const box = ".basicgamecarousel_TextBoxCarouselContents_3bv";
    const css = [
      `${box} { background: var(--g1-bg-color, #333); font-weight: bold; }`,
      `${box} span { color: var(--g1-font-color, #fff); }`,
    ];
    expect(read(css)).toEqual({ "data-ds-theme-clc": "bg bold color" });
    expect(read([`${box} { display: none; }`])).toEqual({ "data-ds-theme-clc": "disable" });
  });

  it("tell the themes known by a variable they set on the page", () => {
    expect(read([], { "--SLH-lift-hero-px": "40px" })).toEqual({ "data-ds-slh": "1" });
    expect(read([], { "--centered-home-padding": "6vw" })).toEqual({ "data-ds-centered": "1" });
    expect(read([], { "--obsidian-main-color": "#101010" })).toEqual({ "data-ds-obsidian": "1" });
  });

  it("tell a theme that rounds corners, and the focus ring it asks for", () => {
    const size = { "--round-radius-size": "8px" };
    expect(read([], size)).toEqual({ "data-ds-round": "1" });
    expect(read([], { "--round-radius-size": "0px" })).toEqual({});
    expect(read([], { "--round-radius-size": "big" })).toEqual({});

    const ring = ".ring { border-radius: calc(var(--round-radius-size) + 2px); }";
    expect(read([ring], size)).toEqual({ "data-ds-round": "1", "data-ds-round-ring": "round" });
    const none =
      ".Focusable:focus { outline: none; animation: none; } .ring { outline: none; animation: none }";
    expect(read([none], size)).toEqual({ "data-ds-round": "1", "data-ds-round-ring": "hidden" });

    // A sheet that names this client's classes shapes the client's ring itself.
    const library = { gamepadDialogClasses: { Button: "b7n" } };
    expect(read([`${ring} .b7n { border-radius: 8px; }`], size, library)).toEqual({
      "data-ds-round": "1",
    });
  });

  it("are read again when a theme's sheet comes, changes or goes", async () => {
    const { home, root } = themed();
    const marks = themeMarks({}, quietLog);
    marks.on(root);
    expect(marksOf(root)).toEqual({});

    const gray = sheet(home.page, ":root { --uninstalled-grayscale: 100%; }");
    await settle();
    expect(marksOf(root)).toEqual({ "data-ds-theme-gray-uninstalled": "true" });

    gray.textContent = ":root { --ren-tilt-angle: 4deg; }";
    await settle();
    expect(marksOf(root)).toMatchObject({ "data-ds-theme-tilted-home": "true" });
    expect(root.hasAttribute("data-ds-theme-gray-uninstalled")).toBe(false);

    gray.remove();
    await settle();
    expect(marksOf(root)).toEqual({});
  });

  it("go from the root when it is let go, and stay off it as the sheets change", async () => {
    const { home, root } = themed([":root { --uninstalled-grayscale: 100%; }"]);
    const marks = themeMarks({}, quietLog);
    marks.on(root);
    marks.off();
    expect(marksOf(root)).toEqual({});
    sheet(home.page, ":root { --ren-tilt-angle: 4deg; }");
    await settle();
    expect(marksOf(root)).toEqual({});
  });
});
