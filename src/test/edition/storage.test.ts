import { describe, expect, it } from "vitest";
import { PREFIX, storagePort } from "../../ports/storage";

function memory(initial: Record<string, string> = {}): Storage & { kept: Map<string, string> } {
  const kept = new Map(Object.entries(initial));
  return {
    kept,
    get length() {
      return kept.size;
    },
    clear: () => kept.clear(),
    getItem: (key) => kept.get(key) ?? null,
    key: (index) => [...kept.keys()][index] ?? null,
    removeItem: (key) => void kept.delete(key),
    setItem: (key, value) => void kept.set(key, value),
  };
}

// Keys the 3.4 line keeps, and the prefixes its reset sweeps.
const EARLIER = {
  "ds-boot-outcomes-v1": "{}",
  ds_usage_v1: "{}",
  "deck-shelves-settings-cache-v3": "{}",
  "deck-shelves:own-tab-guard": "{}",
};

describe("the storage", () => {
  it("keeps a value as JSON under its own prefix, reads it back and removes it", async () => {
    const renderer = memory(EARLIER);
    const storage = storagePort(renderer);
    await storage.write("cache", { rev: 2 });
    expect(renderer.kept.get(`${PREFIX}cache`)).toBe('{"rev":2}');
    expect(await storage.read("cache")).toEqual({ rev: 2 });
    await storage.remove("cache");
    expect(await storage.read("cache")).toBeUndefined();
    expect(Object.fromEntries(renderer.kept)).toEqual(EARLIER);
  });

  it("starts no key the way the 3.4 line does, so that line's reset leaves it alone", () => {
    for (const swept of ["ds-", "ds_", "deck-shelves-", "deck-shelves:", "__ds_"])
      expect(PREFIX.startsWith(swept)).toBe(false);
  });

  it("reads a text that does not parse as nothing", async () => {
    const renderer = memory({ [`${PREFIX}cache`]: "{not json" });
    expect(await storagePort(renderer).read("cache")).toBeUndefined();
  });

  it("rejects a write the renderer's storage refuses", async () => {
    const full = memory();
    full.setItem = () => {
      throw new Error("quota");
    };
    await expect(storagePort(full).write("cache", 1)).rejects.toThrow("quota");
  });

  it("lists the names it holds alone, without the prefix", async () => {
    const renderer = memory(EARLIER);
    const storage = storagePort(renderer);
    expect(await storage.keys()).toEqual([]);
    for (const key of ["a", "b:1", "c"]) await storage.write(key, 1);
    await storage.remove("c");
    expect(await storage.keys()).toEqual(["a", "b:1"]);
    expect(await storagePort(renderer).keys()).toEqual(["a", "b:1"]);
  });

  it("rejects a listing that fails", async () => {
    const refused = memory({ [`${PREFIX}a`]: "1" });
    refused.key = () => {
      throw new Error("refused");
    };
    await expect(storagePort(refused).keys()).rejects.toThrow("refused");
  });
});
