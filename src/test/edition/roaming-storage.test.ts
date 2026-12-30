import { createRoamingStorage } from "@open-gaming-tools/steam";
import { describe, expect, it } from "vitest";
import { roamingStoragePort } from "../../ports/roaming-storage";
import { fakeClient } from "./fake-client";

// The port over a client whose storage is `store`.
const over = (store: unknown) =>
  roamingStoragePort(
    createRoamingStorage({ global: { SteamClient: { RoamingStorage: store } } }),
    store,
  );

describe("the roaming storage", () => {
  it("keeps a text in the account's storage and reads it back", async () => {
    const fake = fakeClient();
    const roaming = over(fake.scope.SteamClient.RoamingStorage);
    await roaming?.write("deck-shelves-core-sync-v1", '{"updatedAt":1}');
    expect(fake.roaming.get("deck-shelves-core-sync-v1")).toBe('{"updatedAt":1}');
    expect(await roaming?.read("deck-shelves-core-sync-v1")).toBe('{"updatedAt":1}');
  });

  it("reads a key the client holds nothing under as none", async () => {
    const roaming = over({ GetString: async () => "", SetString: async () => {} });
    expect(await roaming?.read("missing")).toBeUndefined();
  });

  it("reads a key the client says it did not find as none, however it says so", async () => {
    for (const said of ["Not found", new Error("Not found"), { message: "Not found" }]) {
      const roaming = over({ GetString: () => Promise.reject(said), SetString: async () => {} });
      expect(await roaming?.read("missing")).toBeUndefined();
    }
  });

  it("rejects a refusal that only mentions something not found", async () => {
    const said = () => Promise.reject(new Error("Account not found"));
    const roaming = over({ GetString: said, SetString: async () => {} });
    await expect(roaming?.read("key")).rejects.toThrow("not read");
  });

  it("rejects when the client refuses, so a failed read is never taken for an empty one", async () => {
    const refuse = async () => {
      throw new Error("offline");
    };
    const roaming = over({ GetString: refuse, SetString: refuse });
    await expect(roaming?.read("key")).rejects.toThrow("not read");
    await expect(roaming?.write("key", "text")).rejects.toThrow("offline");
  });

  it("rejects an answer that is not text, which is no empty key either", async () => {
    const odd = over({ GetString: async () => ({ value: 1 }), SetString() {} });
    await expect(odd?.read("odd")).rejects.toThrow("not read");
  });

  it("removes a key, so the core can clean the account's earlier copies", async () => {
    const fake = fakeClient();
    const roaming = over(fake.scope.SteamClient.RoamingStorage);
    await roaming?.write("deck-shelves-sync", "{}");
    await roaming?.remove?.("deck-shelves-sync");
    expect(fake.roaming.has("deck-shelves-sync")).toBe(false);
  });

  it("leaves the removal out on a client whose storage has none", () => {
    const roaming = over({ GetString: async () => "", SetString: async () => {} });
    expect(roaming).toBeDefined();
    expect(roaming?.remove).toBeUndefined();
  });

  it("is absent on a client without that storage", () => {
    expect(over(undefined)).toBeUndefined();
    expect(over({ GetString: async () => "" })).toBeUndefined();
    expect(over({ SetString: async () => {} })).toBeUndefined();
  });
});
