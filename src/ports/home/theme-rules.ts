// The plugin's rules for the themes that style the client's Home, over the marks on the area's root
// and the hooks the core keeps on its rows and cards. The themes keep the order their rules always
// had: at the same weight, a later one wins.

const ROOT = "#deck-shelves-home-root";
const SHEET_ID = "deck-shelves-themes";

// The core's parts of a row and a card, by its hooks.
const CARDS = '[data-ds-part="row-cards"]';
const TITLE = "[data-ds-title-position]";
const ART = '[data-ds-part="card-art"]';
const NAME = '[data-ds-part="card-text"]';
const COMPAT = '[data-ds-part="compat"]';
const NO_ART = '[data-ds-no-art="true"]';
// The height of the plugin's block above the area, which the rows that fill the window leave out.
const TOP = "var(--ds-home-top, 0px)";
// An end card's art has no hook of its own, so its class stands in beside the hook.
const END_ART = `:is(${ART}, .ds-end-card-art)`;

/** The client's classes the rules reach, by the names the loader's library has for them now. */
export interface RuleNames {
  /** The ring the client draws around what has the focus. */
  readonly focusRing?: string;
}

// The focus ring lies outside the area, so a rule on it reads a mark on the page's root.
const ring = (name: string | undefined, mark: string, body: string) =>
  name ? `html${mark} [class~="${name}"] { ${body} }` : "";

// The Home held to the window's height: the row in the recents' place pinned to its foot with the
// art behind it rising from there, and the other rows below the fold.
function lifted(): string {
  const on = `${ROOT}[data-ds-slh="1"]`;
  return `
${on} { height: calc(100vh - 56px - ${TOP}); overflow: visible; }
${on} [data-sh-plugin], ${on} [data-ds-client-recents] { height: 100%; position: relative; }
${on} [data-ds-recents="true"] + [data-shelfid] { margin-top: calc(100vh - 56px - ${TOP}); }
${on} [data-ds-recents="true"] { position: absolute !important; bottom: 0 !important; left: 0 !important; right: 0 !important; height: auto !important; padding-top: calc(var(--SLH-lift-hero-px, 0px) + 6px); }
${on} [data-ds-recents="true"] [data-ds-part="hero"] { top: auto !important; bottom: 0 !important; height: calc(100vh + 56px) !important; }
`;
}

// The theme's side padding, which it named differently from one version to the next: the first
// name set wins, as it did when the plugin read them one by one.
const PADDING = [
  "--center-home-padding",
  "--centered-home-padding",
  "--center-home-padding-x",
  "--center-home-x",
  "--ch-padding",
  "--centered-padding",
].reduceRight((rest, name) => `var(${name}, ${rest})`, "0px");

function centered(): string {
  const on = `${ROOT}[data-ds-centered="1"]`;
  return `
${on} [data-ds-client-recents] { padding-left: ${PADDING}; padding-right: ${PADDING}; box-sizing: border-box; }
${on} ${CARDS}, ${on} ${TITLE} { padding-left: 0 !important; }
`;
}

// The large art behind a shelf in grey, as the theme draws the client's own.
const dark = () => `
${ROOT}[data-ds-obsidian="1"] [data-ds-part="hero-art"] { filter: grayscale(1) contrast(1.1); }
`;

// The theme takes the client's focus mark off its cards and its ring, so the plugin's goes too.
function plainFocus({ focusRing }: RuleNames): string {
  const mark = '[data-ds-theme-focus-round-compat="true"]';
  return `
${ROOT}${mark} [data-ds-card]:is(:focus, .sh-focus, :hover) { box-shadow: none !important; }
${ring(focusRing, mark, "animation: none !important; border: none !important; outline: none !important; opacity: 0 !important;")}
`;
}

// The ring the theme asks for, where its sheet does not reach the ring by this client's names.
const round = ({ focusRing }: RuleNames) => `
${ring(focusRing, '[data-ds-round-ring="round"]', "border-radius: calc(var(--round-radius-size) + 2px);")}
${ring(focusRing, '[data-ds-round-ring="hidden"]', "outline: none; animation: none;")}
`;

const TILT = "var(--ren-tilt-angle, -5deg)";
const LIFT = "scale(1.05) translateZ(7px)";
const AWAY = "scale(var(--ren-view-more-focus-scale, 0.88))";

// Cards drawn at an angle: by a skew or turned in depth, all one way or the focused one facing
// the viewer and the ones after it turned the other way. The refresh card's art leans back
// inside its card, and the compatibility mark stays upright on a skewed card.
function tilted(): string {
  const on = `${ROOT}[data-ds-theme-tilted-home="true"]`;
  const skew = `${ROOT}[data-ds-theme-tilt-method="skew"]`;
  const deep = `${ROOT}[data-ds-theme-tilt-method="3d"]`;
  const oneWay = '[data-ds-theme-tilt-direction="one-way"]';
  const against = '[data-ds-theme-tilt-direction="opposites"]';
  const focused = "[data-ds-card]:is(:focus, .sh-focus)";
  const after = "[data-ds-card].sh-focus ~ [data-ds-card]";
  const moves = "transition: transform 0.4s !important;";
  return `
${on} ${CARDS} { overflow-y: visible !important; perspective: 600px !important; }
${skew} [data-ds-card] { transform: skew(${TILT}) !important; ${moves} }
${skew}${against} ${after} { transform: skew(calc(-1 * ${TILT})) !important; }
${skew}${oneWay} ${focused} { transform: skew(${TILT}) ${LIFT} !important; z-index: 3 !important; }
${skew}${against} ${focused} { transform: ${LIFT} !important; z-index: 3 !important; }
${deep} [data-ds-card] { transform: perspective(600px) rotateY(calc(2 * ${TILT})) !important; transform-style: preserve-3d !important; ${moves} }
${deep}${against} ${after} { transform: perspective(600px) rotateY(calc(-2 * ${TILT})) !important; }
${deep}${oneWay} ${focused} { transform: perspective(600px) rotateY(calc(2 * ${TILT})) ${LIFT} !important; z-index: 3 !important; }
${deep}${against} ${focused} { transform: ${LIFT} !important; z-index: 3 !important; }
${skew} [data-ds-card="refresh"] ${END_ART} { transform: skew(${TILT}) ${AWAY} !important; ${moves} }
${deep} [data-ds-card="refresh"] ${END_ART} { transform: perspective(600px) rotateY(calc(-2 * ${TILT})) ${AWAY} !important; ${moves} }
${on} ${CARDS} > [data-ds-card]:first-child { margin-left: var(--ren-most-recent-offset, 2%); }
${skew} [data-ds-card] ${COMPAT} { transform: skew(calc(-1 * ${TILT})); }
`;
}

// The client's own large-art layout: the row in the recents' place sits at the foot of a box that
// clears the button legend at the window's foot, which is drawn outside the page, and the art
// behind it fills the window from under the header.
function largeArt(): string {
  const on = `${ROOT}[data-ds-theme-big-art="true"]`;
  return `
${on} [data-ds-recents="true"] { height: calc(100vh - 120px - ${TOP}) !important; padding-top: 0 !important; display: flex !important; flex-direction: column; justify-content: flex-end; }
${on} [data-ds-recents="true"] [data-ds-part="hero"] { top: calc(-56px - ${TOP}) !important; bottom: auto !important; height: 100vh !important; }
`;
}

// A library game's card without the installed mark; a store game outside the library stays as it is.
function grayUninstalled(): string {
  const away = `${ROOT}[data-ds-theme-gray-uninstalled="true"] [data-ds-card="game"]:not([data-ds-installed]):not([data-ds-outside])`;
  return `
${away} ${ART} { opacity: var(--uninstalled-opacity, 0.5) !important; filter: brightness(var(--ds-card-dim, 0.9)) grayscale(var(--uninstalled-grayscale, 100%)) !important; }
${away}:is(:focus, .sh-focus, :hover) ${ART} { opacity: var(--uninstalled-focus-opacity, 0.9) !important; filter: brightness(1) grayscale(var(--uninstalled-focus-grayscale, 90%)) !important; }
`;
}

// Twenty shadows with no offset draw the theme's outline around the letters.
const OUTLINE = Array(20)
  .fill("0 0 var(--g1-stroke-size, 1px) var(--g1-stroke-color, #000)")
  .join(", ");

// The box of a card without art, one rule for each option the theme has on.
function textBox(): string {
  const on = (option: string) => `${ROOT}[data-ds-theme-clc~="${option}"] ${NO_ART}`;
  return `
${ROOT}[data-ds-theme-clc] ${NO_ART} ${NAME} { opacity: 1 !important; }
${on("bg")} ${ART} { background: var(--g1-bg-color, #333333aa) !important; }
${on("bgimg")} ${ART} { background-image: var(--g1-bg-image) !important; background-size: cover !important; background-repeat: no-repeat !important; background-position: center !important; }
${on("color")} ${NAME} { color: var(--g1-font-color, #fff); }
${on("bold")} ${NAME} { font-weight: bold; }
${on("outline")} ${NAME} { text-shadow: ${OUTLINE}; }
${on("disable")} ${NAME} { display: none !important; }
`;
}

const RULES = [
  lifted,
  centered,
  dark,
  plainFocus,
  round,
  tilted,
  largeArt,
  grayUninstalled,
  textBox,
];

/** The corner a theme gives every radius, for the core's rows and the UI library on any root of
 *  the page. Without the theme's variable it sets nothing, and each radius keeps its own. */
export const CORNER_RULE = ":root { --sh-corner: var(--round-radius-size); }";

/** The new badge in the fill and the letters a theme gives the client's own badges and toggles,
 *  and the compatibility marks in the colours it gives the client's, on any root of the page;
 *  without them each keeps the core's. */
export const BADGE_RULE = `:root {
  --ds-new-badge-bg: var(--colored-toggles-main-color);
  --ds-new-badge-color: var(--colored-toggles-friends-text-color);
  --ds-compat-device: var(--custom-compat-icons-deck);
  --ds-compat-verified: var(--custom-compat-icons-verified);
  --ds-compat-playable: var(--custom-compat-icons-playable);
  --ds-compat-unsupported: var(--custom-compat-icons-unsupported);
  --ds-compat-bg: var(--custom-compat-icons-bg);
}`;

// A shelf whose option hides the badges another plugin puts on cards.
const OTHER_BADGES = `${ROOT} [data-ds-hide-other-badge="true"] .nonsteam-badge { display: none !important; }`;

/** The whole sheet, the themes in their order. */
export const themeRules = (names: RuleNames): string =>
  [CORNER_RULE, BADGE_RULE, ...RULES.map((rules) => rules(names)), OTHER_BADGES].join("\n");

/** The sheet in each page the area goes to, from the first time it goes there until `remove`. */
export function themeSheet(names: () => RuleNames) {
  const pages = new Set<Document>();
  let text: string | undefined;
  return {
    put(page: Document): void {
      if (page.getElementById(SHEET_ID) && pages.has(page)) return;
      text ??= themeRules(names());
      const sheet = page.getElementById(SHEET_ID) ?? page.createElement("style");
      sheet.id = SHEET_ID;
      sheet.textContent = text;
      (page.head ?? page.documentElement).append(sheet);
      pages.add(page);
    },
    remove(): void {
      for (const page of pages) page.getElementById(SHEET_ID)?.remove();
      pages.clear();
    },
  };
}
