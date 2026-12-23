// The core's catalogs, one chunk of the bundle per language, loaded when the client's language
// asks for it. English is in the core itself. A chunk carries its catalog as JSON text: imported
// as JSON, every key would also be a named export, written twice in the chunk.
import { VARIANT_BASES } from "@deck-shelves/core";
import type { Catalog } from "@deck-shelves/core/presentation";

/** A chunk of the bundle with one catalog's JSON text. */
export type CatalogText = { readonly default: string };

const CATALOGS: Readonly<Record<string, () => Promise<CatalogText>>> = {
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

/** The catalog a chunk carries. */
export const catalogIn = (chunk: CatalogText): Catalog => JSON.parse(chunk.default) as Catalog;

async function read(language: string): Promise<Catalog | undefined> {
  const chunk = await CATALOGS[language]?.();
  return chunk && catalogIn(chunk);
}

/** A language's catalog, or none for a language that ships no catalog. A regional variant's chunk
 *  carries only what differs from the catalog it builds on (scripts/build/variant-catalogs.mjs),
 *  so that one loads with it and lies under it. English, which en-GB builds on, has no chunk
 *  here: what en-GB does not carry is the core's own English. */
export async function catalogOf(language: string): Promise<Catalog | undefined> {
  const base = VARIANT_BASES[language];
  const [own, under] = await Promise.all([read(language), base ? read(base) : undefined]);
  return own && { ...under, ...own };
}
