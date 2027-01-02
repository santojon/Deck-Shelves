// Which themes style the client's Home, as marks on the area's root for the plugin's own rules: told
// by the theme loader's sheets (a class of the client's by the name the loader's library has for it
// now) and the page's variables, with the client's colours beside.
import type { Logger } from "@deck-shelves/core";
import { guarded, memberOf } from "../shape";
import { classTable, clientClass, named } from "./classes";
import { paint, unpaint } from "./colors";
import { themeSheet } from "./theme-rules";

type Marks = Readonly<Record<string, string | undefined>>;

/** The names a theme's sheet can carry for a class of the client's. */
interface ClassNames {
  /** The box of a card that shows its game's name as text. */
  readonly textBox: readonly string[];
  /** The client's dialog button, which every theme that restyles the client names. */
  readonly button: string | undefined;
  /** The boxes of the large art behind the client's recents row. */
  readonly heroArt: readonly string[];
  /** The box of the client's recents row, its large art included. */
  readonly recents: readonly string[];
  /** The name over a card of the client's rows. */
  readonly gameLabel: readonly string[];
}

/** What a theme is told apart by. */
interface Seen {
  readonly page: Document;
  /** The text of every sheet the theme loader put in the page. */
  readonly sheets: string;
  readonly names: ClassNames;
  /** A variable set on the page, or the empty text. */
  variable(name: string): string;
}

const SHEETS = "style.css-loader-style";

// The members of the client's module for the large art behind its recents row.
const HERO_ART = ["RecentGamesBackgroundContainer", "RecentGamesBackgroundImages"] as const;

// A theme's source names a class as its module and member; the sheet in the page has that name, or
// the one the running client gives the class.
function classNames(page: Document, library: unknown): ClassNames {
  const row = (key: string) =>
    clientClass(page, library, ["gameRow", key], ["BasicGameCarousel", "CarouselGameLabel"]);
  const both = (written: string, member: string) =>
    [written, row(member)].flatMap((name) => name ?? []);
  return {
    textBox: both("basicgamecarousel_TextBoxCarouselContents", "TextBoxCarouselContents"),
    button: named(memberOf(library, "gamepadDialogClasses"), "Button"),
    ...recentsNames(library),
    gameLabel: both("basicgamecarousel_CarouselGameLabel", "CarouselGameLabel"),
  };
}

// The written name of the art covers each of its boxes; the module's table gives the names the
// running client uses.
function recentsNames(library: unknown): Pick<ClassNames, "heroArt" | "recents"> {
  const table = classTable(library, ...HERO_ART);
  const now = (...members: readonly string[]) =>
    members.flatMap((member) => named(table, member) ?? []);
  return {
    heroArt: ["gamepadhomerecentgames_RecentGamesBackground", ...now(...HERO_ART)],
    recents: [
      "gamepadhomerecentgames_RecentGamesInnerContainer",
      ...now("RecentGamesInnerContainer"),
    ],
  };
}

function seenIn(page: Document, names: ClassNames): Seen {
  const computed = page.defaultView?.getComputedStyle(page.documentElement);
  const sheets = Array.from(page.querySelectorAll(SHEETS), (sheet) => sheet.textContent ?? "");
  return {
    page,
    sheets: sheets.join("\n"),
    names,
    variable: (name) => computed?.getPropertyValue(name).trim() ?? "",
  };
}

const on = (yes: boolean) => (yes ? "true" : undefined);
const one = (yes: boolean) => (yes ? "1" : undefined);
const escaped = (text: string) => text.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");

// Whether a rule on one of the names sets what `sets` matches, from the property's first letter.
const styles = (sheets: string, names: readonly string[], sets: string) =>
  names.some((name) => new RegExp(`${escaped(name)}[\\w-]*[^}]*(?<![\\w-])${sets}`, "i").test(sheets));

// The client's own layout with one large piece of art.
const largeArt = ({ page }: Seen): Marks => ({
  "data-ds-theme-big-art": on(page.querySelector(".BigArtMode") !== null),
});

// Cards drawn at an angle: by a skew or turned in depth, all one way or the focused one against
// the others.
function tilted({ sheets }: Seen): Marks {
  if (!/--ren-tilt-angle\s*:/i.test(sheets)) return {};
  const turned = /transform\s*:[^;}]*(rotateY|perspective\([^)]*\))[^;}]*--ren-tilt-angle/i;
  const against = />\s*div\.gpfocuswithin\s*~\s*div/i;
  return {
    "data-ds-theme-tilted-home": "true",
    "data-ds-theme-tilt-method": turned.test(sheets) ? "3d" : "skew",
    "data-ds-theme-tilt-direction": against.test(sheets) ? "opposites" : "one-way",
  };
}

// The large art behind the recents row without its fade. A theme can light the art up and keep the
// fade, so its brightness tells nothing.
const noHeroGradient = ({ sheets, names }: Seen): Marks => ({
  "data-ds-theme-no-hero-gradient": on(
    styles(sheets, names.heroArt, "(?:-webkit-)?mask-image\\s*:\\s*none"),
  ),
});

// The recents row, or the large art behind it, as tall as the window.
const heroFullscreen = ({ sheets, names }: Seen): Marks => ({
  "data-ds-theme-hero-fullscreen": on(
    styles(sheets, [...names.recents, ...names.heroArt], "height\\s*:\\s*100vh"),
  ),
});

const noHomeText = ({ sheets, names }: Seen): Marks => ({
  "data-ds-theme-no-home-text": on(styles(sheets, names.gameLabel, "visibility\\s*:\\s*hidden")),
});

const grayUninstalled = ({ sheets }: Seen): Marks => ({
  "data-ds-theme-gray-uninstalled": on(/--uninstalled-grayscale\s*:/i.test(sheets)),
});

// The client's focus mark taken off its cards and its ring.
const plainFocus = ({ sheets }: Seen): Marks => ({
  "data-ds-theme-focus-round-compat": on(
    /appportrait_blinker_[\w-]*flangrande/i.test(sheets) ||
      /focusring_blinker_[\w-]*flangrande/i.test(sheets),
  ),
});

// What the theme does to the box of a card without art, one word for each option it has on.
const TEXT_BOX: readonly (readonly [string, string])[] = [
  ["disable", "display\\s*:\\s*none"],
  ["bgimg", "background-image\\s*:\\s*var\\(--g1-bg-image"],
  ["bg", "background\\s*:\\s*var\\(--g1-bg-color"],
  ["bold", "font-weight\\s*:\\s*bold"],
  ["outline", "text-shadow\\s*:"],
  ["color", "color\\s*:\\s*var\\(--g1-font-color"],
];

function textBox({ sheets, names }: Seen): Marks {
  const options = TEXT_BOX.filter(([, sets]) => styles(sheets, names.textBox, sets));
  return { "data-ds-theme-clc": options.map(([option]) => option).join(" ") || undefined };
}

// The Home held to the window's height, with the recents row at its foot.
const lifted = (seen: Seen): Marks => ({
  "data-ds-slh": one(seen.variable("--SLH-lift-hero-px") !== ""),
});

// The theme's own name for its side padding changed from one version to the next.
const PADDINGS = [
  "--center-home-padding",
  "--centered-home-padding",
  "--center-home-padding-x",
  "--center-home-x",
  "--ch-padding",
  "--centered-padding",
];

const centered = (seen: Seen): Marks => ({
  "data-ds-centered": one(PADDINGS.some((name) => seen.variable(name) !== "")),
});

const dark = (seen: Seen): Marks => ({
  "data-ds-obsidian": one(seen.variable("--obsidian-main-color") !== ""),
});

const ROUND_RING = "calc(var(--round-radius-size) + 2px)";
const NO_RING =
  /\.Focusable:focus\s*\{\s*outline:\s*none;\s*animation:\s*none;?\s*\}\s*\.[\w-]+\s*\{\s*outline:\s*none;\s*animation:\s*none;?\s*\}/;

// The theme shapes the client's focus ring by the ring's class. A sheet that names none of this
// client's classes leaves the ring as it was, so the mark says which ring the theme asks for.
function ringOf({ sheets, names }: Seen): string | undefined {
  if (names.button !== undefined && sheets.includes(names.button)) return undefined;
  if (sheets.includes(ROUND_RING)) return "round";
  return NO_RING.test(sheets) ? "hidden" : undefined;
}

function round(seen: Seen): Marks {
  const size = seen.variable("--round-radius-size");
  if (!/^\d*\.?\d+px$/.test(size) || Number.parseFloat(size) <= 0) return {};
  return { "data-ds-round": "1", "data-ds-round-ring": ringOf(seen) };
}

const THEMES = [
  largeArt,
  noHeroGradient,
  heroFullscreen,
  noHomeText,
  tilted,
  grayUninstalled,
  plainFocus,
  textBox,
  lifted,
  centered,
  dark,
  round,
];

/** Every mark a root can carry. */
export const THEME_MARKS = [
  "data-ds-theme-big-art",
  "data-ds-theme-no-hero-gradient",
  "data-ds-theme-hero-fullscreen",
  "data-ds-theme-no-home-text",
  "data-ds-theme-tilted-home",
  "data-ds-theme-tilt-method",
  "data-ds-theme-tilt-direction",
  "data-ds-theme-gray-uninstalled",
  "data-ds-theme-focus-round-compat",
  "data-ds-theme-clc",
  "data-ds-slh",
  "data-ds-centered",
  "data-ds-obsidian",
  "data-ds-round",
  "data-ds-round-ring",
];

// The marks that also go on the page's root, for the rules on the client's focus ring. The ring is
// on every page of the client, so they stay there while the plugin runs, the area there or not.
const PAGE_MARKS = ["data-ds-theme-focus-round-compat", "data-ds-round-ring"];

function put(el: Element, marks: Marks, names: readonly string[]): void {
  for (const mark of names) {
    const value = marks[mark];
    if (value === undefined) el.removeAttribute(mark);
    else el.setAttribute(mark, value);
  }
}

interface Theming {
  readonly library: unknown;
  readonly log: Logger;
  readonly sheet: ReturnType<typeof themeSheet>;
  readonly changed: MutationObserver;
  names: ClassNames | undefined;
  /** The page the area was last in: its sheets are followed, and the rules are there. */
  page: Document | undefined;
  root: HTMLElement | undefined;
}

function read(t: Theming, page: Document): Marks {
  t.names ??= classNames(page, t.library);
  const seen = seenIn(page, t.names);
  return Object.fromEntries(THEMES.flatMap((theme) => Object.entries(theme(seen))));
}

function stamp(t: Theming): void {
  const page = t.page;
  if (!page) return;
  const marks = guarded(t.log, "the page's themes were not read", () => read(t, page)) ?? {};
  put(page.documentElement, marks, PAGE_MARKS);
  const root = t.root;
  if (!root) return;
  put(root, marks, THEME_MARKS);
  guarded(t.log, "the client's colours were not read", () => paint(root));
}

function letGo(t: Theming): void {
  const root = t.root;
  t.root = undefined;
  if (!root) return;
  put(root, {}, THEME_MARKS);
  unpaint(root);
}

function leavePage(t: Theming): void {
  t.changed.disconnect();
  if (t.page) put(t.page.documentElement, {}, PAGE_MARKS);
  t.page = undefined;
}

function pageAt(t: Theming, page: Document): void {
  if (page === t.page) return;
  leavePage(t);
  t.page = page;
  guarded(t.log, "the themes' rules were not put in the page", () => t.sheet.put(page));
  t.changed.observe(page.head, { childList: true, subtree: true });
}

function rootAt(t: Theming, next: HTMLElement): void {
  letGo(t);
  pageAt(t, next.ownerDocument);
  t.root = next;
  stamp(t);
}

const focusRingOf = (library: unknown) => named(memberOf(library, "focusRingClasses"), "FocusRing");

/** The marks on the area's root and the page's, read again whenever the page's sheets change, and
 *  the plugin's rules for them in each page the root goes to. `restyled` hears each change. */
export function themeMarks(library: unknown, log: Logger, restyled = () => {}) {
  const t: Theming = {
    library,
    log,
    sheet: themeSheet(() => ({ focusRing: focusRingOf(library) })),
    changed: new MutationObserver(() => {
      stamp(t);
      restyled();
    }),
    names: undefined,
    page: undefined,
    root: undefined,
  };
  return {
    /** Marks the root, and follows the sheets of its page. */
    on: (next: HTMLElement) => rootAt(t, next),
    /** Takes the marks off the root; the page keeps its own. */
    off: () => letGo(t),
    /** Takes every mark off, and the rules out of every page. */
    stop(): void {
      letGo(t);
      leavePage(t);
      t.sheet.remove();
    },
  };
}

export type ThemeMarks = ReturnType<typeof themeMarks>;
