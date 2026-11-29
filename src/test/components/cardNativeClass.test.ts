// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import shipped from "../../runtime/classmap.json";
import { resolveNativeCardClass } from "../../components/shelf/cardUtils";

const g = globalThis as any;

afterEach(() => {
  document.body.innerHTML = "";
  delete g.__DS_CLASS_MAP;
});

describe("the classes a card takes from Steam's own card", () => {
  it("are this client's card class and the shipped one, so a theme written for either reaches the card", () => {
    g.__DS_CLASS_MAP = { nativeCard: "cardNow" };
    expect(resolveNativeCardClass(document)?.split(" ")).toEqual(["cardNow", shipped.nativeCard]);
  });

  it("copy a native card on screen, without Steam's focus classes", () => {
    g.__DS_CLASS_MAP = { nativeCard: "cardNow" };
    const native = document.createElement("div");
    native.className = "cardNow extraNow Panel Focusable gpfocus";
    document.body.append(native);
    expect(resolveNativeCardClass(document)?.split(" ")).toEqual(["cardNow", "extraNow", shipped.nativeCard]);
  });

  it("name the shipped class once on the client it was read from", () => {
    g.__DS_CLASS_MAP = { nativeCard: shipped.nativeCard };
    expect(resolveNativeCardClass(document)).toBe(shipped.nativeCard);
  });
});
