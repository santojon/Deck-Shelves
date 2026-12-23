// What runs in the client beside the plugin, as the loader and the pages show it: the loader's own
// list of plugins, the theme loader's sheets, and the marks other plugins put on the page. Only
// names and presence are read.
import type english from "../../texts/en-US.json";
import { itemsOf, textOf } from "../client/values";
import { isObject, memberOf } from "../ports/shape";
import { forcedParty } from "../qa/flags";

export type PartyId = "loader" | "themes" | "tabs" | "cloud" | "badges";

/** The parties the Diagnostics lists, in its order. */
export const PARTIES: readonly PartyId[] = ["loader", "themes", "tabs", "cloud", "badges"];

/** Each party's name in the edition's catalog. */
export const PARTY_TEXTS: Readonly<Record<PartyId, keyof typeof english>> = {
  loader: "diag_decky",
  themes: "diag_css_loader",
  tabs: "diag_tabmaster",
  cloud: "diag_unifideck",
  badges: "diag_nonsteambadges",
};

/** What a reading of the parties looks at. */
export interface Seen {
  /** The client's global object, which holds the loader's. */
  readonly scope: unknown;
  /** The pages the parties draw in: the controller interface's and the plugin's own. */
  readonly pages: readonly Document[];
  /** The plugins the loader lists, by name. */
  readonly plugins: readonly string[];
}

// The loader's global object has gone by either name.
const LOADER = ["DeckyPluginLoader", "deckyPluginLoader"];
const loaderIn = (scope: unknown) => LOADER.map((name) => memberOf(scope, name)).find(isObject);

/** The plugins the loader lists, by name, each once and sorted. */
export function pluginNames(scope: unknown): string[] {
  const loader = loaderIn(scope);
  let names: string[] = [];
  try {
    const list = memberOf(loader, "plugins") ?? memberOf(loader, "pluginList");
    names = itemsOf(list).flatMap((plugin) => textOf(memberOf(plugin, "name")) ?? []);
  } catch {
    // The list is the loader's own; one that throws on a read lists nothing.
  }
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

const isDocument = (page: Document | undefined): page is Document =>
  page !== undefined && typeof page.querySelector === "function";

/** A reading over the client's global object and the pages, each page once. */
export function seenIn(scope: unknown, pages: readonly (Document | undefined)[]): Seen {
  return { scope, pages: [...new Set(pages.filter(isDocument))], plugins: pluginNames(scope) };
}

const SHEETS = "style.css-loader-style";

/** How many sheets the theme loader put in the pages. */
export const themeSheets = (seen: Pick<Seen, "pages">): number =>
  seen.pages.reduce((count, page) => count + page.querySelectorAll(SHEETS).length, 0);

const listed = (seen: Seen, names: readonly string[]) =>
  seen.plugins.some((plugin) => names.some((name) => name.toLowerCase() === plugin.toLowerCase()));

const marked = (seen: Seen, selector: string) =>
  seen.pages.some((page) => page.querySelector(selector) !== null);

// The names each plugin has gone by, compared without case.
const THEME_LOADER = ["CSS Loader"];
const TABS = ["TabMaster"];
const CLOUD = ["UnifiDeck", "UnifyDeck"];
const CLOUD_GLOBALS = ["UnifiDeck", "UnifyDeck", "Unifideck"];
const CLOUD_MARKS = '#unifideck-tab-hider, [data-tab-id^="unifideck-"]';
const BADGES = ["NonSteamLaunchersBadges", "NonSteamBadges", "Non-Steam Badges"];
const BADGE_MARK = ".nonsteam-badge";

const RUNS: Readonly<Record<PartyId, (seen: Seen) => boolean>> = {
  loader: (seen) => loaderIn(seen.scope) !== undefined,
  themes: (seen) => themeSheets(seen) > 0,
  tabs: (seen) => listed(seen, TABS),
  cloud: (seen) =>
    listed(seen, CLOUD) ||
    marked(seen, CLOUD_MARKS) ||
    CLOUD_GLOBALS.some((name) => memberOf(seen.scope, name) !== undefined),
  badges: (seen) => listed(seen, BADGES),
};

// A development build may force a party's presence, to show both sides of a detection.
const forced = (id: PartyId, runs: boolean) => (__QA_ON__ ? (forcedParty(id) ?? runs) : runs);

/** Which of the parties run now. */
export function partiesRunning(seen: Seen): Readonly<Record<PartyId, boolean>> {
  const runs = PARTIES.map((id) => [id, forced(id, RUNS[id](seen))] as const);
  return Object.fromEntries(runs) as Record<PartyId, boolean>;
}

/** Whether another plugin's badge shows on the games from outside the store: that plugin runs,
 *  or its badge is on a page. */
export const badgesShown = (seen: Seen): boolean =>
  forced("badges", listed(seen, BADGES) || marked(seen, BADGE_MARK));

/** Whether the loader lists the theme loader, whose themes the backend names. */
export const themeLoaderListed = (seen: Seen): boolean => listed(seen, THEME_LOADER);

/** Whether the loader lists the tab plugin, whose tabs the plugin imports. */
export const tabsListed = (scope: unknown): boolean =>
  forced("tabs", listed({ scope, pages: [], plugins: pluginNames(scope) }, TABS));
