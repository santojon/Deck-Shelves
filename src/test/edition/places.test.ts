// @vitest-environment jsdom
import type { DraftFields, PlaceRows, Presentation } from "@deck-shelves/core/presentation";
import coreEnglish from "@deck-shelves/core/i18n/en-US.json";
import { act, createElement, Fragment, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BadgeRow, badgeSwitches, ShelfBadge } from "../../places/badge";
import { overviewItems, tourText } from "../../places/docs";
import { Experimental } from "../../places/experimental";
import { placeTexts } from "../../places/texts";

type Doc = Record<string, unknown>;

/** A facade with what the places read: the document, its preferences, the copies, the Home. */
function fakeFacade(doc: Doc, given: { holds?: boolean; failed?: boolean } = {}) {
  let current = doc;
  const heard = new Set<() => void>();
  const sets: [string, unknown][] = [];
  const facade = {
    document: {
      current: () => current,
      subscribe(listener: () => void) {
        heard.add(listener);
        return () => heard.delete(listener);
      },
    },
    preferences: {
      async set(field: string, value: unknown) {
        sets.push([field, value]);
        current = { ...current, [field]: value };
        for (const listener of heard) listener();
        return true;
      },
    },
    copies: { holds: () => given.holds !== false, subscribe: () => () => {} },
    mounts: { failure: () => (given.failed ? "boom" : undefined), subscribe: () => () => {} },
  };
  return { facade: facade as unknown as Presentation, sets };
}

/** Rows as the panel joins them, or as the column does; `hidden` rows stay out of the panel. */
const rowsOf = (column = false, hidden: string[] = []): PlaceRows => ({
  column,
  confirm: () => () => {},
  row: (key, node) =>
    hidden.includes(key) ? null : createElement("div", { key, "data-row": key }, node),
});

const texts = placeTexts(undefined);
let root: Root | undefined;
let container: HTMLElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

async function drawn(node: ReactNode) {
  root = createRoot(container);
  await act(async () => root?.render(createElement(Fragment, null, node)));
  return container;
}

const row = (key: string) => container.querySelector<HTMLElement>(`[data-row="${key}"]`);
const switchOf = (key: string) => row(key)?.querySelector<HTMLElement>('[role="switch"]');

function experimental(doc: Doc, given: { holds?: boolean } = {}) {
  const { facade, sets } = fakeFacade(doc, given);
  const element = createElement(Experimental, { facade, rows: rowsOf(), texts });
  return { element, sets };
}

describe("the experimental rows", () => {
  it("offer the own tab while this copy holds it, and save a change", async () => {
    const { element, sets } = experimental({ ownQamTabEnabled: false });
    await drawn(element);
    expect(row("ownQamTabEnabled")?.textContent).toContain("Own Quick Access tab");
    await act(async () => switchOf("ownQamTabEnabled")?.click());
    expect(sets).toEqual([["ownQamTabEnabled", true]]);
  });

  it("offer no row that forces the themes, whatever the settings hold", async () => {
    await drawn(experimental({ forceThemeCss: true }, { holds: false }).element);
    expect(container.querySelectorAll("[data-row]")).toHaveLength(0);
  });

  it("leave the own tab out while another copy holds it", async () => {
    await drawn(experimental({}, { holds: false }).element);
    expect(row("ownQamTabEnabled")).toBeNull();
  });
});

describe("the badge rows", () => {
  it("hide the other plugin's badge on every shelf, where it shows", async () => {
    const { facade, sets } = fakeFacade({});
    await drawn(createElement(BadgeRow, { facade, rows: rowsOf(), texts, shown: () => true }));
    expect(row("globalHideNonSteamBadge")?.textContent).toContain("Hide Non-SteamBadges badges");
    await act(async () => switchOf("globalHideNonSteamBadge")?.click());
    expect(sets).toEqual([["globalHideNonSteamBadge", true]]);
  });

  it("stay out where the other plugin's badge does not show", async () => {
    const { facade } = fakeFacade({});
    await drawn(createElement(BadgeRow, { facade, rows: rowsOf(), texts, shown: () => false }));
    expect(row("globalHideNonSteamBadge")).toBeNull();
  });

  it("are off in the panel while the Home failed, and not in the column", async () => {
    const { facade } = fakeFacade({}, { failed: true });
    await drawn(createElement(BadgeRow, { facade, rows: rowsOf(), texts, shown: () => true }));
    expect(switchOf("globalHideNonSteamBadge")?.getAttribute("aria-disabled")).toBe("true");
    const column = createElement(BadgeRow, {
      facade,
      rows: rowsOf(true),
      texts,
      shown: () => true,
    });
    await act(async () => root?.render(column));
    expect(switchOf("globalHideNonSteamBadge")?.getAttribute("aria-disabled")).not.toBe("true");
  });

  it("set the shelf's own flag in a shelf editor", async () => {
    let held: unknown = false;
    const draft: DraftFields = {
      smart: false,
      get: () => held,
      set: (_, value) => {
        held = value;
      },
    };
    await drawn(createElement(ShelfBadge, { draft, texts, shown: () => true }));
    await act(async () => container.querySelector<HTMLElement>('[role="switch"]')?.click());
    expect(held).toBe(true);
  });

  it("give a shelf menu the shelf's own switch, where the other plugin's badge shows", () => {
    expect(badgeSwitches(texts, () => true)).toEqual([
      { field: "hideNonSteamBadge", label: "Hide Non-SteamBadges badges" },
    ]);
    expect(badgeSwitches(texts, () => false)).toEqual([]);
  });
});

describe("the documentation's lines", () => {
  it("add the edition's items to four of the overview's groups, each after the core's item it followed", async () => {
    const after = (group: string) => overviewItems(texts, group).map((item) => item.after);
    expect(after("about_group_v25_new")).toEqual(["about_feature_light_mode"]);
    expect(after("about_group_shelves_filters")).toEqual(["about_feature_online_shelves"]);
    expect(after("about_group_appearance")).toEqual(["start"]);
    expect(after("about_group_management")).toEqual([
      "about_feature_import_export",
      "about_feature_api",
    ]);
    expect(overviewItems(texts, "about_group_how_to")).toEqual([]);
    const named = ["v25_new", "shelves_filters", "management"].flatMap((group) =>
      after(`about_group_${group}`),
    );
    expect(named.filter((key) => !(key in coreEnglish))).toEqual([]);
    await drawn(overviewItems(texts, "about_group_v25_new").map((item) => item.text));
    expect(container.textContent).toContain("EmuDeck");
  });

  it("word the two tour steps that name other plugins, and no other", async () => {
    expect(tourText(texts, "search")).toBeUndefined();
    await drawn(tourText(texts, "tools"));
    expect(container.textContent).toContain("TabMaster and UnifiDeck");
  });
});
