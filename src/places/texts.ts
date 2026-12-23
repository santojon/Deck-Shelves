// The edition's own texts: the few its rows in the core's screens need that name the loader or
// other plugins. One catalog per language beside the core's; English is in the bundle, and the
// others load when the client's language asks for one.
import type { EnvironmentPort } from "@deck-shelves/core";
import {
  type Catalog,
  languageOf,
  type Translate,
  translator,
} from "@deck-shelves/core/presentation";
import english from "../../texts/en-US.json";
import { catalogOf } from "../texts";

const ENGLISH = "en-US";

// Each catalog but English loads as its JSON text, read by `parsed`: imported as JSON, every key
// would also become a named export, written twice in each language's chunk.
const CATALOGS: Readonly<Record<string, () => Promise<{ default: string }>>> = {
  "de-DE": () => import("../../texts/de-DE.json?raw"),
  "en-GB": () => import("../../texts/en-GB.json?raw"),
  "es-419": () => import("../../texts/es-419.json?raw"),
  "es-ES": () => import("../../texts/es-ES.json?raw"),
  "fr-CA": () => import("../../texts/fr-CA.json?raw"),
  "fr-FR": () => import("../../texts/fr-FR.json?raw"),
  "it-IT": () => import("../../texts/it-IT.json?raw"),
  "ja-JP": () => import("../../texts/ja-JP.json?raw"),
  "ko-KR": () => import("../../texts/ko-KR.json?raw"),
  "nl-NL": () => import("../../texts/nl-NL.json?raw"),
  "pl-PL": () => import("../../texts/pl-PL.json?raw"),
  "pt-BR": () => import("../../texts/pt-BR.json?raw"),
  "pt-PT": () => import("../../texts/pt-PT.json?raw"),
  "ru-RU": () => import("../../texts/ru-RU.json?raw"),
  "tr-TR": () => import("../../texts/tr-TR.json?raw"),
  "uk-UA": () => import("../../texts/uk-UA.json?raw"),
  "zh-CN": () => import("../../texts/zh-CN.json?raw"),
  "zh-TW": () => import("../../texts/zh-TW.json?raw"),
};

const parsed = (loaded: { default: string }): Catalog => JSON.parse(loaded.default) as Catalog;

/** The languages the edition's catalog ships for, English among them. */
export const EDITION_LANGUAGES: readonly string[] = [ENGLISH, ...Object.keys(CATALOGS)];

/** A language's catalog of the edition's texts, or none for a language it does not ship. */
export async function editionCatalogOf(language: string): Promise<Catalog | undefined> {
  if (language === ENGLISH) return english;
  const loaded = await CATALOGS[language]?.();
  return loaded && parsed(loaded);
}

/** Hands `take` one key's text in each language the edition ships: English at once, the others as
 *  their catalogs load. */
export function eachLanguage(key: string, take: (language: string, text: string) => void): void {
  const found = (language: string, catalog: Catalog) => {
    const text = catalog[key];
    if (text !== undefined) take(language, text);
  };
  found(ENGLISH, english);
  for (const [language, load] of Object.entries(CATALOGS))
    void load().then((loaded) => found(language, parsed(loaded)), () => {});
}

// One language's texts, the edition's and the core's, with the edition's English under both.
async function both(language: string): Promise<Translate> {
  const [core, own] = await Promise.all([catalogOf(language), editionCatalogOf(language)]);
  return translator(language, { ...english, ...core, ...own });
}

/** The places' texts in the client's language now, and a notice when they change. */
export function placeTexts(locale: EnvironmentPort["locale"] | undefined) {
  let current = translator(ENGLISH, english);
  let asked = ENGLISH;
  const listeners = new Set<() => void>();

  function tell(next: Translate): void {
    current = next;
    for (const listener of Array.from(listeners)) listener();
  }

  async function follow(): Promise<void> {
    const language = languageOf(locale?.current());
    if (language === asked) return;
    asked = language;
    const next = await both(language).catch(() => undefined);
    // A language asked for later wins over this one.
    if (next !== undefined && asked === language) tell(next);
  }

  const stop = locale?.subscribe(() => void follow());
  void follow();
  return {
    current: () => current,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    stop: () => stop?.(),
  };
}

export type PlaceTexts = ReturnType<typeof placeTexts>;
