// The core's catalogs as the bundle carries them: each one minified, and each regional variant as
// only the texts that differ from the catalog it builds on, which `src/texts.ts` lays over the base
// when it loads. The core keeps every catalog whole; only the bundle drops what a variant repeats.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { VARIANT_BASES } from "@deck-shelves/core";

const TEXT = ".json?raw";
const require = createRequire(import.meta.url);
// Where the installed core keeps its catalogs, as the bundler names the folder.
const FOLDER = path.dirname(require.resolve("@deck-shelves/core/i18n/en-US.json"));

const whole = (language) => JSON.parse(readFileSync(path.join(FOLDER, `${language}.json`), "utf8"));

// The language of a core catalog the edition loads as its text, `<folder>/<language>.json?raw`.
function languageOf(id) {
  const file = id.endsWith(TEXT) ? id.slice(0, -TEXT.length) : "";
  return path.dirname(file) === FOLDER ? path.basename(file) : undefined;
}

/** A catalog's text as the bundle carries it; `read` gives a language's whole catalog. */
export function shippedCatalog(language, read) {
  const own = read(language);
  const base = VARIANT_BASES[language];
  if (!base) return JSON.stringify(own);
  const under = read(base);
  const differs = ([key, text]) => under[key] !== text;
  return JSON.stringify(Object.fromEntries(Object.entries(own).filter(differs)));
}

/** Loads each of the core's catalogs, in a build, as `shippedCatalog` gives it. */
export function variantCatalogs() {
  return {
    name: "variant-catalogs",
    enforce: "pre",
    apply: "build",
    load(id) {
      const language = languageOf(id);
      return language ? `export default ${JSON.stringify(shippedCatalog(language, whole))};` : null;
    },
  };
}
