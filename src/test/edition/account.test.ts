import { createAccountStore } from "@open-gaming-tools/steam";
import { describe, expect, it } from "vitest";
import { accountPort } from "../../ports/account";

const ID = "76561198000000042";
const signedIn = (strSteamID: unknown) => ({ GetCurrentUser: () => ({ strSteamID }) });
const account = (session: unknown) =>
  accountPort({ account: createAccountStore({ global: { App: session } }) });

describe("the account", () => {
  it("gives the id the client holds for the signed-in user", () => {
    expect(account(signedIn(ID)).current()).toBe(ID);
  });

  it("is unknown while nobody is signed in, and for an id of another shape", () => {
    for (const id of ["76561197960265728", "76561198", "1234567890123456789", 7, undefined])
      expect(account(signedIn(id)).current()).toBeUndefined();
    expect(account(undefined).current()).toBeUndefined();
  });

  it("reads the user the client keeps when it has no call for it, or the call fails", () => {
    const kept = { m_CurrentUser: { strSteamID: ID } };
    expect(account(kept).current()).toBe(ID);
    const failing = {
      ...kept,
      GetCurrentUser() {
        throw new Error("not yet");
      },
    };
    expect(account(failing).current()).toBe(ID);
  });

  it("finds the user of a client that made its session after the plugin started", () => {
    const scope: { App?: unknown } = {};
    const port = accountPort({ account: createAccountStore({ global: scope }) });
    expect(port.current()).toBeUndefined();
    scope.App = signedIn(ID);
    expect(port.current()).toBe(ID);
  });

  it("follows the client, which sends no notice of a sign-in", () => {
    const stop = account(signedIn(ID)).subscribe(() => {
      throw new Error("no notice is expected");
    });
    expect(stop()).toBeUndefined();
  });
});
