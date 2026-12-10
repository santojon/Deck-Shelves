import { LANGUAGES } from "@deck-shelves/core/presentation";
import { describe, expect, it, vi } from "vitest";
import { EDITION_LANGUAGES, editionCatalogOf, placeTexts } from "../../places/texts";
import { catalogOf } from "../../texts";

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
});

describe("the places' texts", () => {
  it("start in English, the edition's over the core's", () => {
    const t = placeTexts(undefined).current();
    expect(t("hide_non_steam_badge")).toBe("Hide Non-SteamBadges badges");
    expect(t("own_qam_tab_restart_title")).toBe("Restart Steam now?");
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
    expect(texts.current()("own_qam_tab_restart_title")).toBe(core?.own_qam_tab_restart_title);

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
