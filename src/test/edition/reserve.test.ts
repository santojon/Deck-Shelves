// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownRootIn, sectionRootIn } from "../../ports/home/reserve";

// The bound React DOM, as on a client whose own has no `createRoot` when `made` is undefined.
const bound = vi.hoisted(() => ({ made: undefined as object | undefined, throws: false }));

vi.mock("@shelveslabs/ui/host-react", async (original) => ({
  ...(await original<object>()),
  createHostRoot: () => {
    if (bound.throws) throw new Error("no root");
    return bound.made;
  },
}));

// A loader's library that gives the module exporting `createRoot`.
function libraryWith(createRoot: (host: Element) => object) {
  const module = { createRoot };
  return {
    findModuleByExport: vi.fn((isIt: (value: unknown, name: string) => boolean) =>
      isIt(createRoot, "createRoot") ? module : undefined,
    ),
  };
}

beforeEach(() => {
  bound.made = undefined;
  bound.throws = false;
});

describe("a root of the edition's own", () => {
  it("is the bound React DOM's where it makes roots", () => {
    bound.made = { render() {} };
    expect(ownRootIn(document.body)).toBe(bound.made);
  });

  it("is none where the bound React DOM makes none, or making one throws", () => {
    expect(ownRootIn(document.body)).toBeUndefined();
    bound.throws = true;
    expect(ownRootIn(document.body)).toBeUndefined();
  });
});

describe("the root of a section in the client's own tab", () => {
  it("is the bound React DOM's where it makes roots, the loader's library left alone", () => {
    bound.made = { render() {} };
    const library = libraryWith(() => ({ render() {} }));
    expect(sectionRootIn(library)(document.body)).toBe(bound.made);
    expect(library.findModuleByExport).not.toHaveBeenCalled();
  });

  it("comes from the loader's createRoot where the bound React DOM makes none", () => {
    const root = { render() {} };
    const library = libraryWith(() => root);
    const rootIn = sectionRootIn(library);
    expect(library.findModuleByExport).not.toHaveBeenCalled();
    expect(rootIn(document.createElement("div"))).toBe(root);
  });

  it("reads the loader's library once for every section, and again while it gave nothing", () => {
    const { findModuleByExport } = libraryWith(() => ({ render() {} }));
    const library = { findModuleByExport: vi.fn((_: unknown): unknown => undefined) };
    const rootIn = sectionRootIn(library);
    expect(rootIn(document.body)).toBeUndefined();
    library.findModuleByExport.mockImplementation(findModuleByExport as (isIt: unknown) => unknown);
    expect(rootIn(document.body)).toBeDefined();
    expect(rootIn(document.body)).toBeDefined();
    expect(library.findModuleByExport).toHaveBeenCalledTimes(2);
  });

  it("is none where neither makes one, or the lookup throws", () => {
    const throwing = {
      findModuleByExport: () => {
        throw new Error("no modules");
      },
    };
    expect(sectionRootIn(undefined)(document.body)).toBeUndefined();
    expect(sectionRootIn(throwing)(document.body)).toBeUndefined();
  });
});
