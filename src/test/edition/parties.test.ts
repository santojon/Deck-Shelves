// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  badgesShown,
  partiesRunning,
  pluginNames,
  seenIn,
  themeLoaderListed,
  themeSheets,
} from "../../places/parties";

const plugin = (name: string) => ({ name, version: "1.0.0" });

/** The client's global object with the loader's, listing these plugins. */
const withLoader = (...names: string[]) => ({
  DeckyPluginLoader: { plugins: names.map(plugin) },
});

function page(markup = ""): Document {
  const made = document.implementation.createHTMLDocument("page");
  made.body.innerHTML = markup;
  return made;
}

afterEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

describe("the loader's plugins", () => {
  it("are listed by name, each once and sorted", () => {
    expect(pluginNames(withLoader("Zeta", "alpha", "Zeta", "Beta"))).toEqual([
      "alpha",
      "Beta",
      "Zeta",
    ]);
  });

  it("are read from a map, from the other list's name and from the global's other name", () => {
    const map = new Map([["a", plugin("Mapped")]]);
    expect(pluginNames({ DeckyPluginLoader: { plugins: map } })).toEqual(["Mapped"]);
    expect(pluginNames({ DeckyPluginLoader: { pluginList: [plugin("Listed")] } })).toEqual([
      "Listed",
    ]);
    expect(pluginNames({ deckyPluginLoader: { plugins: [plugin("Lower")] } })).toEqual(["Lower"]);
  });

  it("are none without the loader, with a list that throws, or for entries without a name", () => {
    expect(pluginNames({})).toEqual([]);
    const throwing = {
      get plugins(): unknown {
        throw new Error("not yet");
      },
    };
    expect(pluginNames({ DeckyPluginLoader: throwing })).toEqual([]);
    expect(pluginNames({ DeckyPluginLoader: { plugins: [{}, { name: 3 }] } })).toEqual([]);
  });
});

describe("the parties", () => {
  it("run as the loader and the pages show them", () => {
    const sheets = page('<style class="css-loader-style"></style>');
    const seen = seenIn(withLoader("tabmaster", "Unifideck", "NonSteamBadges"), [sheets]);
    expect(partiesRunning(seen)).toEqual({
      loader: true,
      themes: true,
      tabs: true,
      cloud: true,
      badges: true,
    });
  });

  it("run none of them on a client without the loader and with plain pages", () => {
    const seen = seenIn({}, [page(), undefined]);
    expect(Object.values(partiesRunning(seen)).some(Boolean)).toBe(false);
  });

  it("know the cloud plugin by its mark on a page and by its global too", () => {
    const marked = seenIn({}, [page('<div data-tab-id="unifideck-steam"></div>')]);
    expect(partiesRunning(marked).cloud).toBe(true);
    const hider = seenIn({}, [page('<div id="unifideck-tab-hider"></div>')]);
    expect(partiesRunning(hider).cloud).toBe(true);
    expect(partiesRunning(seenIn({ UnifyDeck: {} }, [])).cloud).toBe(true);
  });

  it("count the theme loader's sheets on every page, each page once", () => {
    const one = page('<style class="css-loader-style"></style>');
    const two = page('<style class="css-loader-style"></style><style class="css-loader-style">');
    expect(themeSheets(seenIn({}, [one, two, one]))).toBe(3);
  });

  it("show the other plugin's badge when it runs, or when its badge is on a page", () => {
    expect(badgesShown(seenIn(withLoader("Non-Steam Badges"), []))).toBe(true);
    expect(badgesShown(seenIn({}, [page('<span class="nonsteam-badge"></span>')]))).toBe(true);
    expect(badgesShown(seenIn(withLoader("Other"), [page()]))).toBe(false);
  });

  it("name the themes through the backend only when the loader lists the theme loader", () => {
    expect(themeLoaderListed(seenIn(withLoader("CSS Loader"), []))).toBe(true);
    expect(themeLoaderListed(seenIn(withLoader("Other"), []))).toBe(false);
  });
});
