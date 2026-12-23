// The core's catalogs, one chunk of the bundle per language, loaded when the client's language
// asks for it. English is in the core itself. Each one loads as its JSON text and is read here:
// imported as JSON, every key would also become a named export, written twice in each chunk.
import type { Catalog } from "@deck-shelves/core/presentation";

const CATALOGS: Readonly<Record<string, () => Promise<{ default: string }>>> = {
  "de-DE": () => import("@deck-shelves/core/i18n/de-DE.json?raw"),
  "en-GB": () => import("@deck-shelves/core/i18n/en-GB.json?raw"),
  "es-419": () => import("@deck-shelves/core/i18n/es-419.json?raw"),
  "es-ES": () => import("@deck-shelves/core/i18n/es-ES.json?raw"),
  "fr-CA": () => import("@deck-shelves/core/i18n/fr-CA.json?raw"),
  "fr-FR": () => import("@deck-shelves/core/i18n/fr-FR.json?raw"),
  "it-IT": () => import("@deck-shelves/core/i18n/it-IT.json?raw"),
  "ja-JP": () => import("@deck-shelves/core/i18n/ja-JP.json?raw"),
  "ko-KR": () => import("@deck-shelves/core/i18n/ko-KR.json?raw"),
  "nl-NL": () => import("@deck-shelves/core/i18n/nl-NL.json?raw"),
  "pl-PL": () => import("@deck-shelves/core/i18n/pl-PL.json?raw"),
  "pt-BR": () => import("@deck-shelves/core/i18n/pt-BR.json?raw"),
  "pt-PT": () => import("@deck-shelves/core/i18n/pt-PT.json?raw"),
  "ru-RU": () => import("@deck-shelves/core/i18n/ru-RU.json?raw"),
  "tr-TR": () => import("@deck-shelves/core/i18n/tr-TR.json?raw"),
  "uk-UA": () => import("@deck-shelves/core/i18n/uk-UA.json?raw"),
  "zh-CN": () => import("@deck-shelves/core/i18n/zh-CN.json?raw"),
  "zh-TW": () => import("@deck-shelves/core/i18n/zh-TW.json?raw"),
};

/** The languages loaded on demand. */
export const LOADED_LANGUAGES: readonly string[] = Object.keys(CATALOGS);

/** A language's catalog, or none for a language that ships no catalog. */
export async function catalogOf(language: string): Promise<Catalog | undefined> {
  const loaded = await CATALOGS[language]?.();
  return loaded && (JSON.parse(loaded.default) as Catalog);
}
