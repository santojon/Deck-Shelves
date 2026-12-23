import { type Catalog, LANGUAGES } from "@deck-shelves/core/presentation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EDITION_LANGUAGES, editionCatalogOf, placeTexts } from "../../places/texts";
import { catalogOf } from "../../texts";

// Each of the edition's catalogs as its file has it.
const FILES = import.meta.glob<Catalog>("../../../texts/*.json", {
  eager: true,
  import: "default",
});
const fileOf = (language: string) =>
  Object.entries(FILES).find(([path]) => path.endsWith(`/${language}.json`))?.[1];

const turn = () => new Promise((done) => setTimeout(done));

function localeOf(tag: string) {
  let current = tag;
  const heard = new Set<() => void>();
  return {
    locale: {
      current: () => current,
      subscribe(listener: () => void) {
        heard.add(listener);
        return () => heard.delete(listener);
      },
    },
    change(next: string) {
      current = next;
      for (const listener of heard) listener();
    },
    heard,
  };
}

describe("the edition's catalog", () => {
  it("ships for every language the core's catalogs ship for", () => {
    expect([...EDITION_LANGUAGES].sort()).toEqual([...LANGUAGES].sort());
  });

  it("has English's keys in every language, each with a text", async () => {
    const english = Object.keys((await editionCatalogOf("en-US")) ?? {}).sort();
    expect(english.length).toBeGreaterThan(0);
    for (const language of LANGUAGES) {
      const catalog = (await editionCatalogOf(language)) ?? {};
      expect(Object.keys(catalog).sort(), language).toEqual(english);
      expect(Object.values(catalog).filter((text) => text.trim() === ""), language).toEqual([]);
    }
  });

  it("answers nothing for a language it does not ship", async () => {
    expect(await editionCatalogOf("xx-XX")).toBeUndefined();
  });

  it("reads every language as its file has it, key by key and in the file's order", async () => {
    for (const language of EDITION_LANGUAGES) {
      const loaded = Object.entries((await editionCatalogOf(language)) ?? {});
      expect(loaded, language).toEqual(Object.entries(fileOf(language) ?? {}));
    }
  });
});

describe("the places' texts", () => {
  it("start in English, the edition's over the core's", () => {
    const t = placeTexts(undefined).current();
    expect(t("hide_non_steam_badge")).toBe("Hide Non-SteamBadges badges");
    expect(t("own_qam_tab_enabled")).toBe("Own Quick Access tab");
  });

  it("follow the client's language, with the core's texts of that language too", async () => {
    const { locale, change } = localeOf("pt-BR");
    const texts = placeTexts(locale);
    const told = vi.fn();
    texts.subscribe(told);
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(1));
    const own = await editionCatalogOf("pt-BR");
    const core = await catalogOf("pt-BR");
    expect(texts.current()("hide_non_steam_badge")).toBe(own?.hide_non_steam_badge);
    expect(texts.current()("own_qam_tab_enabled")).toBe(core?.own_qam_tab_enabled);

    change("de-DE");
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(2));
    const german = await editionCatalogOf("de-DE");
    expect(texts.current()("hide_non_steam_badge")).toBe(german?.hide_non_steam_badge);
  });

  it("read the traditional catalog for Chinese as written in Taiwan or Hong Kong", async () => {
    const texts = placeTexts(localeOf("zh-HK").locale);
    const told = vi.fn();
    texts.subscribe(told);
    await vi.waitFor(() => expect(told).toHaveBeenCalled());
    const traditional = await editionCatalogOf("zh-TW");
    expect(texts.current()("hide_non_steam_badge")).toBe(traditional?.hide_non_steam_badge);
  });

  it("stop hearing the client's language once stopped", () => {
    const { locale, heard } = localeOf("en-US");
    const texts = placeTexts(locale);
    expect(heard.size).toBe(1);
    texts.stop();
    expect(heard.size).toBe(0);
  });
});

describe("a catalog whose text does not read", () => {
  const GERMAN = "../../../texts/de-DE.json?raw";

  async function withBrokenGerman() {
    vi.resetModules();
    vi.doMock(GERMAN, () => ({ default: "{" }));
    return import("../../places/texts");
  }

  afterEach(() => {
    vi.doUnmock(GERMAN);
    vi.resetModules();
  });

  it("leaves the places' texts in the language they were in", async () => {
    const texts = await withBrokenGerman();
    const { locale, change } = localeOf("pt-BR");
    const places = texts.placeTexts(locale);
    const told = vi.fn();
    places.subscribe(told);
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(1));
    const portuguese = places.current()("hide_non_steam_badge");

    change("de-DE");
    await expect(texts.editionCatalogOf("de-DE")).rejects.toThrow(SyntaxError);
    await turn();
    expect(told).toHaveBeenCalledTimes(1);
    expect(places.current()("hide_non_steam_badge")).toBe(portuguese);
  });

  it("is left out of what each language is handed, and the others still arrive", async () => {
    const texts = await withBrokenGerman();
    const got = new Map<string, string>();
    texts.eachLanguage("hide_non_steam_badge", (language, text) => got.set(language, text));
    await vi.waitFor(() => expect(got.size).toBe(texts.EDITION_LANGUAGES.length - 1));
    expect(got.has("de-DE")).toBe(false);
  });
});
