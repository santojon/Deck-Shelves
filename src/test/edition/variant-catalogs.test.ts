import { VARIANT_BASES } from "@deck-shelves/core";
import { type Catalog, LANGUAGES } from "@deck-shelves/core/presentation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { shippedCatalog } from "../../../scripts/build/variant-catalogs.mjs";

// Each catalog whole, as its file in the core has it.
const FILES = import.meta.glob<Catalog>("../../../node_modules/@deck-shelves/core/i18n/*.json", {
  eager: true,
  import: "default",
});
const whole = (language: string): Catalog =>
  Object.entries(FILES).find(([path]) => path.endsWith(`/${language}.json`))?.[1] ?? {};
const shipped = (language: string) => JSON.parse(shippedCatalog(language, whole)) as Catalog;

describe("the catalogs the bundle carries", () => {
  it("hold of a regional variant only its own texts, which over its base read as the whole", () => {
    for (const [variant, base] of Object.entries(VARIANT_BASES)) {
      const own = shipped(variant);
      expect({ ...whole(base), ...own }, variant).toEqual(whole(variant));
      expect(Object.keys(own).length, variant).toBeLessThan(Object.keys(whole(variant)).length);
    }
  });

  it("hold every other language whole", () => {
    for (const language of LANGUAGES.filter((language) => !(language in VARIANT_BASES))) {
      expect(Object.keys(whole(language)).length, language).toBeGreaterThan(0);
      expect(shipped(language), language).toEqual(whole(language));
    }
  });
});

describe("a regional variant loaded as the bundle carries it", () => {
  const chunkOf = (variant: string) => `@deck-shelves/core/i18n/${variant}.json?raw`;

  async function loaded(variant: string) {
    vi.resetModules();
    vi.doMock(chunkOf(variant), () => ({ default: shippedCatalog(variant, whole) }));
    const { catalogOf } = await import("../../texts");
    return catalogOf(variant);
  }

  afterEach(() => {
    for (const variant of Object.keys(VARIANT_BASES)) vi.doUnmock(chunkOf(variant));
    vi.resetModules();
  });

  it("reads as the whole, over the catalog it builds on", async () => {
    for (const variant of ["es-419", "fr-CA", "pt-PT"]) {
      expect(await loaded(variant), variant).toEqual(whole(variant));
    }
  });

  it("reads as its own texts alone when it builds on English, which the core has", async () => {
    expect(await loaded("en-GB")).toEqual(shipped("en-GB"));
  });
});
