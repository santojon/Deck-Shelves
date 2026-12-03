// The core's catalogs, one chunk of the bundle per language, loaded when the client's language
// asks for it. English is in the core itself.
import type { Catalog } from "@deck-shelves/core/presentation";

const CATALOGS: Readonly<Record<string, () => Promise<{ default: Catalog }>>> = {
  "de-DE": () => import("@deck-shelves/core/texts/de-DE.json"),
  "en-GB": () => import("@deck-shelves/core/texts/en-GB.json"),
  "es-419": () => import("@deck-shelves/core/texts/es-419.json"),
  "es-ES": () => import("@deck-shelves/core/texts/es-ES.json"),
  "fr-CA": () => import("@deck-shelves/core/texts/fr-CA.json"),
  "fr-FR": () => import("@deck-shelves/core/texts/fr-FR.json"),
  "it-IT": () => import("@deck-shelves/core/texts/it-IT.json"),
  "ja-JP": () => import("@deck-shelves/core/texts/ja-JP.json"),
  "ko-KR": () => import("@deck-shelves/core/texts/ko-KR.json"),
  "nl-NL": () => import("@deck-shelves/core/texts/nl-NL.json"),
  "pl-PL": () => import("@deck-shelves/core/texts/pl-PL.json"),
  "pt-BR": () => import("@deck-shelves/core/texts/pt-BR.json"),
  "pt-PT": () => import("@deck-shelves/core/texts/pt-PT.json"),
  "ru-RU": () => import("@deck-shelves/core/texts/ru-RU.json"),
  "tr-TR": () => import("@deck-shelves/core/texts/tr-TR.json"),
  "uk-UA": () => import("@deck-shelves/core/texts/uk-UA.json"),
  "zh-CN": () => import("@deck-shelves/core/texts/zh-CN.json"),
  "zh-TW": () => import("@deck-shelves/core/texts/zh-TW.json"),
};

/** The languages loaded on demand. */
export const LOADED_LANGUAGES: readonly string[] = Object.keys(CATALOGS);

/** A language's catalog, or none for a language that ships no catalog. */
export async function catalogOf(language: string): Promise<Catalog | undefined> {
  return (await CATALOGS[language]?.())?.default;
}
