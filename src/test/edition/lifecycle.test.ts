import { describe, expect, it } from "vitest";
import { lifecyclePort } from "../../ports/lifecycle";

describe("the lifecycle", () => {
  it("gives each activation its own id, and says only the first is new to the client's session", () => {
    const scope = {};
    const first = lifecyclePort(scope);
    const second = lifecyclePort(scope);
    expect(first.activationId).not.toBe(second.activationId);
    expect([first.newSession, second.newSession]).toEqual([true, false]);
  });

  it("starts a new session with a new global object, as a client restart gives", () => {
    lifecyclePort({});
    expect(lifecyclePort({}).newSession).toBe(true);
  });

  it("does not read the mark the 3.4 line keeps for its own count", () => {
    expect(lifecyclePort({ __DECK_SHELVES_BOOT_EVALUATED__: true }).newSession).toBe(true);
  });

  it("leaves Safe Mode to the core, which counts the starts", () => {
    expect("safeMode" in lifecyclePort({})).toBe(false);
  });
});
