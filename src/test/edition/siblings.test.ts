import { describe, expect, it } from "vitest";
import { linkedRepos } from "../../../scripts/ci/siblings.mjs";

describe("linked libraries", () => {
  it("names the sibling repositories package.json links to", () => {
    const manifest = {
      dependencies: { "@deck-shelves/core": "link:../deck-shelves-core", react: "19.3.1" },
      devDependencies: { "@shelveslabs/ui": "link:../ui", vitest: "^5.1.0" },
    };
    expect(linkedRepos(manifest)).toEqual(["deck-shelves-core", "ui"]);
  });

  it("names none for packages from the registry or links outside the parent folder", () => {
    const manifest = { dependencies: { a: "1.0.0", b: "link:../../elsewhere/b", c: "file:../c" } };
    expect(linkedRepos(manifest)).toEqual([]);
  });
});
