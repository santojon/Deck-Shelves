// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { ownRootIn } from "../../ports/home/reserve";

// The bound React DOM, as on a client whose own has no `createRoot` when `made` is undefined.
const bound = vi.hoisted(() => ({ made: undefined as object | undefined }));

vi.mock("@shelveslabs/ui/host-react", async (original) => ({
  ...(await original<object>()),
  createHostRoot: () => bound.made,
}));

// A loader's library whose module lookup answers the module that exports `createRoot`.
function libraryWith(createRoot: (host: Element) => object) {
  const module = { createRoot };
  return {
    findModuleByExport: (isIt: (value: unknown, name: string) => boolean) =>
      isIt(createRoot, "createRoot") ? module : undefined,
  };
}

describe("a root of the edition's own", () => {
  it("is the bound React DOM's where it makes roots", () => {
    bound.made = { render() {} };
    const loaderRoot = vi.fn();
    expect(ownRootIn(libraryWith(loaderRoot))(document.body)).toBe(bound.made);
    expect(loaderRoot).not.toHaveBeenCalled();
  });

  it("comes from the loader's createRoot where the bound React DOM makes none", () => {
    bound.made = undefined;
    const root = { render() {} };
    const host = document.createElement("div");
    const made = ownRootIn(libraryWith(() => root))(host);
    expect(made).toBe(root);
  });

  it("is none where neither makes one, or the lookup throws", () => {
    bound.made = undefined;
    const throwing = {
      findModuleByExport: () => {
        throw new Error("no modules");
      },
    };
    expect(ownRootIn(undefined)(document.body)).toBeUndefined();
    expect(ownRootIn(throwing)(document.body)).toBeUndefined();
  });
});
