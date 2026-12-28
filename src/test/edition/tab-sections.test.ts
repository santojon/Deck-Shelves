// @vitest-environment jsdom
import type { ClientPlaces, ClientPlacesReport, QuickAccessTabs } from "@open-gaming-tools/steam";
import { describe, expect, it, vi } from "vitest";
import { tabSectionsPort } from "../../ports/tab-sections";
import { quietLog } from "./fake-loader";

// The places reader with the tabs place as a test sets it.
function places(tabs: Partial<QuickAccessTabs> | null, line: object = {}): ClientPlaces {
  const report = { places: [{ name: "quickAccessTabs", found: tabs !== null, readsLeft: 3, ...line }] };
  return {
    quickAccess: null,
    gameMenu: null,
    quickAccessTabs: tabs as QuickAccessTabs | null,
    read: vi.fn(async () => report as unknown as ClientPlacesReport),
    report: () => report as unknown as ClientPlacesReport,
    subscribe: () => () => {},
  };
}

const port = (from: ClientPlaces) => tabSectionsPort({ places: from, root: () => undefined, log: quietLog }).port;

describe("the Tab sections binding", () => {
  it("gives the contract's reasons for what the steam package answers", () => {
    expect(port(places(null)).anchors("quick-settings").reasons).toEqual({
      top: "pending",
      end: "pending",
    });
    expect(port(places(null, { reason: "unverified" })).anchors("friends").reasons).toEqual({
      top: "unsupported",
      end: "unsupported",
    });
    const strip = places({
      inStrip: () => ["notifications", "quick-settings", "performance"],
      overlayLevel: () => "no-level-control",
    });
    const sections = port(strip);
    expect(sections.anchors("quick-settings")).toEqual({ anchors: ["top", "end"], reasons: {} });
    expect(sections.anchors("help").reasons).toEqual({ top: "unsupported", end: "unsupported" });
    expect(sections.anchors("performance").reasons).toEqual({
      "before-overlay-level": "not-found",
      "after-overlay-level": "not-found",
    });
    expect(sections.anchors("notifications")).toEqual({
      anchors: [],
      reasons: { top: "unsupported", end: "unsupported" },
    });
  });

  it("reads the places only once the core first asks", () => {
    const from = places(null);
    const sections = port(from);
    expect(from.read).not.toHaveBeenCalled();
    sections.anchors("quick-settings");
    expect(from.read).toHaveBeenCalledTimes(1);
  });
});
