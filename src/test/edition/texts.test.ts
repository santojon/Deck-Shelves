import { LANGUAGES } from "@deck-shelves/core/presentation";
import { describe, expect, it } from "vitest";
import { catalogOf, LOADED_LANGUAGES } from "../../texts";

describe("the core's catalogs", () => {
  it("load on demand for every language the core ships but English", () => {
    expect([...LOADED_LANGUAGES, "en-US"].sort()).toEqual([...LANGUAGES].sort());
  });

  it("answer a language's texts, and nothing for a language without a catalog", async () => {
    const portuguese = await catalogOf("pt-BR");
    expect(typeof portuguese?.plugin_name).toBe("string");
    expect(await catalogOf("xx-XX")).toBeUndefined();
  });
});
