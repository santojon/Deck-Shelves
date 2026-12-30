import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { linkedRepos, prepare } from "../../../scripts/ci/siblings.mjs";

let root = "";

function repo(name: string, links: string[] = []) {
  const dependencies = Object.fromEntries(links.map((link) => [`@x/${link}`, `link:../${link}`]));
  mkdirSync(path.join(root, name), { recursive: true });
  writeFileSync(path.join(root, name, "package.json"), JSON.stringify({ dependencies }));
}

// Clones by writing the repository with the links each one has upstream.
function fakeActions(upstream: Record<string, string[]>) {
  const done: string[] = [];
  return {
    done,
    clone: (name: string) => {
      repo(name, upstream[name]);
      done.push(`clone ${name}`);
    },
    build: (target: string) => done.push(`build ${target.split("/").pop()}`),
  };
}

afterEach(() => rmSync(root, { recursive: true, force: true }));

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

  it("clones what is missing and builds each one after the libraries it links", () => {
    root = mkdtempSync(path.join(tmpdir(), "siblings-"));
    repo("edition", ["core", "ui"]);
    const fake = fakeActions({ core: ["ui", "data"], ui: [], data: [] });
    prepare(path.join(root, "edition"), fake);
    expect(fake.done).toEqual([
      ...["clone core", "clone ui", "build ui"],
      ...["clone data", "build data", "build core"],
    ]);
  });

  it("follows the links of a folder already there and leaves that folder unbuilt", () => {
    root = mkdtempSync(path.join(tmpdir(), "siblings-"));
    repo("edition", ["core"]);
    repo("core", ["data"]);
    const fake = fakeActions({ data: [] });
    prepare(path.join(root, "edition"), fake);
    expect(fake.done).toEqual(["clone data", "build data"]);
  });
});
