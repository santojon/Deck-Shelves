import { describe, expect, it } from "vitest";
import { roamingStoragePort } from "../../ports/roaming-storage";
import { fakeClient } from "./fake-client";

describe("the roaming storage", () => {
  it("keeps a text in the account's storage and reads it back", async () => {
    const fake = fakeClient();
    const roaming = roamingStoragePort(fake.scope.SteamClient.RoamingStorage);
    await roaming?.write("deck-shelves-core-sync-v1", '{"updatedAt":1}');
    expect(fake.roaming.get("deck-shelves-core-sync-v1")).toBe('{"updatedAt":1}');
    expect(await roaming?.read("deck-shelves-core-sync-v1")).toBe('{"updatedAt":1}');
  });

  it("reads a key the client holds nothing under, or something that is not text, as none", async () => {
    const roaming = roamingStoragePort({ GetString: async () => "", SetString: async () => {} });
    expect(await roaming?.read("missing")).toBeUndefined();
    const odd = roamingStoragePort({ GetString: async () => ({ value: 1 }), SetString() {} });
    expect(await odd?.read("odd")).toBeUndefined();
  });

  it("rejects when the client refuses, so a failed read is never taken for an empty one", async () => {
    const refuse = async () => {
      throw new Error("offline");
    };
    const roaming = roamingStoragePort({ GetString: refuse, SetString: refuse });
    await expect(roaming?.read("key")).rejects.toThrow("offline");
    await expect(roaming?.write("key", "text")).rejects.toThrow("offline");
  });

  it("is absent on a client without that storage", () => {
    expect(roamingStoragePort(undefined)).toBeUndefined();
    expect(roamingStoragePort({ GetString: async () => "" })).toBeUndefined();
  });
});
