import { afterEach, describe, expect, it, vi } from "vitest";
import shipped from "../../runtime/classmap.json";

const g = globalThis as any;

async function load(tables: Array<Record<string, string>>): Promise<Record<string, string>> {
  vi.resetModules();
  delete g.__DS_CLASS_MAP;
  vi.doMock("../../runtime/host/decky", () => ({
    findClassModule: (filter: (m: Record<string, string>) => boolean) => tables.find((m) => filter(m)),
  }));
  await import("../../runtime/embeddedClassMap");
  return g.__DS_CLASS_MAP;
}

afterEach(() => {
  vi.doUnmock("../../runtime/host/decky");
  vi.resetModules();
  delete g.__DS_CLASS_MAP;
});

describe("the class map at start", () => {
  it("is the shipped one when the library names nothing", async () => {
    expect(await load([])).toEqual(shipped);
  });

  it("takes from this client the classes it still names and keeps the shipped ones for the rest", async () => {
    const card = { LibraryItemBox: "cardNow", Draggable: "dragNow", BasicMode: "basicNow", LibraryItemOverlayOuterArea: "overlayNow" };
    const row = { BasicGameCarousel: "rowNow", BasicGameCarouselItemMediaContainer: "mediaNow", CarouselGameLabelWrapper: "labelOuterNow", CarouselGameLabel: "labelNow" };
    const map = await load([{ Unrelated: "x" }, card, row]);
    expect(map).toMatchObject({
      nativeCard: "cardNow", nativeCardInner: "dragNow", nativeCardFocusable: "basicNow", nativeCardOverlay: "overlayNow",
      scrollGrid: "rowNow", nativeCardWrapper: "mediaNow", nativeLabelOuter: "labelOuterNow", nativeLabelInner: "labelNow",
    });
    for (const key of ["viewport", "nativeCardArt", "heroRoot", "heroInner", "shelfSection", "nativeShelfContainer"] as const) expect(map[key]).toBe(shipped[key]);
  });

  it("keeps a shipped class where the client's table lacks the key or holds no name", async () => {
    const map = await load([{ LibraryItemBox: "cardNow", Draggable: "dragNow", BasicMode: "" }]);
    expect([map.nativeCard, map.nativeCardFocusable, map.nativeCardOverlay]).toEqual(["cardNow", shipped.nativeCardFocusable, shipped.nativeCardOverlay]);
  });

  it("survives a library whose lookup throws", async () => {
    vi.resetModules();
    delete g.__DS_CLASS_MAP;
    vi.doMock("../../runtime/host/decky", () => ({ findClassModule: () => { throw new Error("lookup"); } }));
    await import("../../runtime/embeddedClassMap");
    expect(g.__DS_CLASS_MAP).toEqual(shipped);
  });
});
