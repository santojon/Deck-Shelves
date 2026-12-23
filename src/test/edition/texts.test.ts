import { type Catalog, LANGUAGES } from "@deck-shelves/core/presentation";
import { describe, expect, it } from "vitest";
import { catalogOf, LOADED_LANGUAGES } from "../../texts";

// Each catalog as its file in the core has it.
const FILES = import.meta.glob<Catalog>("../../../node_modules/@deck-shelves/core/i18n/*.json", {
  eager: true,
  import: "default",
});
const fileOf = (language: string) =>
  Object.entries(FILES).find(([path]) => path.endsWith(`/${language}.json`))?.[1];

describe("the core's catalogs", () => {
  it("load on demand for every language the core ships but English", () => {
    expect([...LOADED_LANGUAGES, "en-US"].sort()).toEqual([...LANGUAGES].sort());
  });

  it("answer a language's texts, and nothing for a language without a catalog", async () => {
    const portuguese = await catalogOf("pt-BR");
    expect(typeof portuguese?.plugin_name).toBe("string");
    expect(await catalogOf("xx-XX")).toBeUndefined();
  });

  it("read every language as its file has it, key by key and in the file's order", async () => {
    for (const language of LOADED_LANGUAGES) {
      const loaded = Object.entries((await catalogOf(language)) ?? {});
      expect(loaded.length, language).toBeGreaterThan(0);
      expect(loaded, language).toEqual(Object.entries(fileOf(language) ?? {}));
    }
  });
});
