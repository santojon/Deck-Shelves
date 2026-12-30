import { afterEach, describe, expect, it, vi } from "vitest";
import { version } from "../../../package.json";
import { qaFlags } from "../../../scripts/build/qa-flags.mjs";
import { memberOf } from "../../ports/shape";
import { accessed, DENIED, type LibraryAccess, libraryAccess } from "../../qa/library-access";

const READS = "__DECK_SHELVES_QA__";

const library = () => ({
  Focusable: () => null,
  DialogButton: () => null,
  Navigation: { Navigate: () => {} },
  toaster: { toast: () => "shown" },
  somethingNew: 1,
});

const read = (lent: unknown, ...members: string[]) => members.map((member) => memberOf(lent, member));

function thrownBy(run: () => unknown): Error {
  try {
    run();
  } catch (error) {
    return error as Error;
  }
  throw new Error("nothing was thrown");
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
  Reflect.deleteProperty(globalThis, READS);
});

describe("the flag that counts the reads of the loader's UI library", () => {
  it("is one of a development build's, and none of a production build's", () => {
    const env = { DS_QA_LIBRARY_ACCESS: "count" };
    expect(qaFlags(env, "development")).toEqual({ LIBRARY_ACCESS: "count" });
    expect(qaFlags(env, "production")).toEqual({});
  });

  it("leaves the library as it is in a build without it, and no reading on the page", () => {
    const lib = library();
    const scope = {};
    expect(accessed(lib, scope, { LEVEL: "light" })).toBe(lib);
    expect(scope).toEqual({});
  });

  it("stops on a value it does not take, saying what it takes", () => {
    for (const value of ["refuse", "deny:", "deny:focus,keyboard", "count,deny"]) {
      const error = thrownBy(() => libraryAccess(value));
      expect(error.message).toContain("DS_QA_LIBRARY_ACCESS takes count, deny or deny:<focus|controls|");
      expect(error.message).toContain(`not "${value}"`);
    }
  });
});

describe("a build that counts the reads", () => {
  it("counts the read off the global and each member under its capability", () => {
    const access = libraryAccess("count", () => 42);
    read(access.lent(library()), "Focusable", "Focusable", "DialogButton", "toaster", "somethingNew", "absent");
    expect(access.reading()).toEqual({
      detector: 1,
      plugin: "deck-shelves",
      version,
      mode: "count",
      denies: [],
      since: 42,
      lib_access_count: 7,
      lib_denied_count: 0,
      capabilities: {
        global: { count: 1, denied: 0, members: { "(globals)": 1 } },
        focus: { count: 2, denied: 0, members: { Focusable: 2 } },
        controls: { count: 1, denied: 0, members: { DialogButton: 1 } },
        notifications: { count: 1, denied: 0, members: { toaster: 1 } },
        other: { count: 2, denied: 0, members: { somethingNew: 1, absent: 1 } },
      },
    });
  });

  it("gives each member as the library holds it", () => {
    const lib = library();
    const lent = libraryAccess("count").lent(lib);
    const names = Object.keys(lib);
    expect(read(lent, ...names)).toEqual(read(lib, ...names));
    expect(memberOf(lent, "Focusable")).toBe(lib.Focusable);
    expect(memberOf(lent, "absent")).toBeUndefined();
  });

  it("gives the same object for the same library, and leaves the library untouched", () => {
    const lib = library();
    const before = Object.getOwnPropertyDescriptors(lib);
    const access = libraryAccess("count");
    expect(access.lent(lib)).toBe(access.lent(lib));
    expect(Object.getOwnPropertyDescriptors(lib)).toEqual(before);
  });

  it("counts the read off the global where the loader has no library", () => {
    const access = libraryAccess("count");
    expect(access.lent(undefined)).toBeUndefined();
    expect(access.reading()).toMatchObject({ lib_access_count: 1, capabilities: { global: { count: 1 } } });
  });

  it("answers plain data that later reads do not change", () => {
    const access = libraryAccess("count");
    const lent = access.lent(library());
    const first = access.reading();
    read(lent, "Navigation");
    expect(first.lib_access_count).toBe(1);
    expect(first.capabilities).not.toHaveProperty("navigation");
    expect(JSON.parse(JSON.stringify(access.reading()))).toEqual(access.reading());
  });
});

describe("a build that refuses the reads", () => {
  it("throws at the read off the global, and counts it as refused", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const access = libraryAccess("deny");
    const error = thrownBy(() => access.lent(library()));
    expect(error.name).toBe(DENIED);
    expect(error.message).toContain("(global: (globals))");
    expect(access.reading()).toMatchObject({
      mode: "deny",
      denies: ["*"],
      lib_access_count: 1,
      lib_denied_count: 1,
      capabilities: { global: { count: 1, denied: 1 } },
    });
  });

  it("refuses only the capabilities it lists, and counts the others", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const lib = library();
    const access = libraryAccess("deny:focus,navigation");
    const lent = access.lent(lib);
    expect(memberOf(lent, "DialogButton")).toBe(lib.DialogButton);
    expect(thrownBy(() => memberOf(lent, "Focusable")).message).toContain("(focus: Focusable)");
    expect(thrownBy(() => memberOf(lent, "Navigation")).name).toBe(DENIED);
    expect(access.reading()).toMatchObject({
      mode: "deny",
      denies: ["focus", "navigation"],
      lib_access_count: 4,
      lib_denied_count: 2,
      capabilities: { controls: { count: 1, denied: 0 }, focus: { count: 1, denied: 1 } },
    });
  });

  it("says a refused member on the console once, and throws at every read of it", () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const access = libraryAccess("deny:focus");
    const lent = access.lent(library());
    for (const _turn of [1, 2, 3]) expect(() => memberOf(lent, "Focusable")).toThrow("(focus: Focusable)");
    expect(said).toHaveBeenCalledTimes(1);
    expect(access.reading().lib_denied_count).toBe(3);
  });
});

describe("the seam with the loader, in a build on the flag", () => {
  // A copy of the seam as a build on `value` loads it, over a page whose loader lends a library.
  async function seam(value: string | undefined) {
    vi.resetModules();
    vi.stubGlobal("__QA_ON__", true);
    vi.stubGlobal("__QA__", value ? { LIBRARY_ACCESS: value } : { LEVEL: "light" });
    vi.stubGlobal("DFL", library());
    return await import("../../shims/host-api");
  }

  const reading = (): LibraryAccess => (Reflect.get(globalThis, READS) as { libraryAccess(): LibraryAccess }).libraryAccess();

  it("counts a read made on purpose, and the page's reading tells it", async () => {
    const { lentLibrary } = await seam("count");
    expect(memberOf(lentLibrary(), "Focusable")).toBe(memberOf(Reflect.get(globalThis, "DFL"), "Focusable"));
    expect(reading()).toMatchObject({
      mode: "count",
      lib_access_count: 2,
      lib_denied_count: 0,
      capabilities: { global: { count: 1 }, focus: { members: { Focusable: 1 } } },
    });
  });

  it("refuses a read made on purpose, and again each time the plugin loads", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const _load of [1, 2]) {
      const { lentLibrary } = await seam("deny");
      expect(thrownBy(lentLibrary).name).toBe(DENIED);
      expect(thrownBy(lentLibrary).name).toBe(DENIED);
      expect(reading()).toMatchObject({ mode: "deny", lib_access_count: 2, lib_denied_count: 2 });
    }
  });

  it("refuses the library's toaster under its own capability", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { lentToast } = await seam("deny:notifications");
    expect(thrownBy(() => lentToast({})).message).toContain("(notifications: toaster)");
    expect(reading().capabilities).toMatchObject({ global: { denied: 0 }, notifications: { denied: 1 } });
  });

  it("reads the library as it is where the build has other flags alone", async () => {
    const { lentLibrary } = await seam(undefined);
    expect(lentLibrary()).toBe(Reflect.get(globalThis, "DFL"));
    expect(Reflect.get(globalThis, READS)).toBeUndefined();
  });
});
