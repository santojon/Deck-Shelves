// @vitest-environment jsdom
import type { DraftFields, PlaceRows, Presentation } from "@deck-shelves/core/presentation";
import coreEnglish from "@deck-shelves/core/texts/en-US.json";
import { act, createElement, Fragment, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BadgeRow, badgeSwitches, ShelfBadge } from "../../places/badge";
import { overviewItems, tourText } from "../../places/docs";
import { type AskRestart, Experimental, restartPrompt } from "../../places/experimental";
import { placeTexts } from "../../places/texts";
import { quietLog } from "./fake-loader";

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
  const askRestart = vi.fn<AskRestart>();
  const element = createElement(Experimental, {
    facade,
    rows: rowsOf(),
    texts,
    askRestart,
  });
  return { element, sets, askRestart };
}

describe("the experimental rows", () => {
  it("offer the own tab while this copy holds it, and ask about the restart on a change", async () => {
    const { element, sets, askRestart } = experimental({ ownQamTabEnabled: false });
    await drawn(element);
    expect(row("ownQamTabEnabled")?.textContent).toContain("Own Quick Access tab (experimental)");
    await act(async () => switchOf("ownQamTabEnabled")?.click());
    expect(sets).toEqual([["ownQamTabEnabled", true]]);
    expect(askRestart).toHaveBeenCalledWith(true, expect.any(Promise), expect.any(Function));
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

/** What the prompt hands the loader's confirmation, its body inside the loader's focus target. */
interface Confirmation {
  readonly strTitle: string;
  readonly strOKButtonText: string;
  readonly strCancelButtonText: string;
  onOK(): void;
  onCancel(): void;
  readonly children: ReactElement<{ children: ReactElement<{ children: string }> }>;
}

/** The loader's library as the prompt reaches it, with what its modal helper was handed. */
function libraryWithModal() {
  const shown: ReactElement<Confirmation>[] = [];
  const closed = vi.fn();
  const ConfirmModal = () => null;
  const Focusable = () => null;
  const showModal = (element: ReactElement<Confirmation>) => {
    shown.push(element);
    return { Close: closed };
  };
  const first = (): Confirmation => {
    const [element] = shown;
    if (element === undefined) throw new Error("nothing was shown");
    return element.props;
  };
  return { library: { showModal, ConfirmModal, Focusable }, shown, first, closed };
}

const bodyText = (props: Confirmation) => props.children.props.children.props.children;

function prompt(library: unknown) {
  const restart = vi.fn();
  const ask = restartPrompt({
    library,
    steam: () => ({ User: { StartRestart: restart } }),
    texts,
    log: quietLog,
  });
  return { ask, restart };
}

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

describe("the restart prompt", () => {
  it("is the screen's own question where the screen asks one, the loader's left alone", async () => {
    const { library, shown } = libraryWithModal();
    const { ask, restart } = prompt(library);
    const confirm = vi.fn((_question: { onConfirm(): void }) => () => {});
    ask(true, Promise.resolve(true), confirm);
    expect(shown).toHaveLength(0);
    expect(confirm.mock.calls[0]?.[0]).toMatchObject({
      title: "Restart Steam now?",
      description: "The Quick Access tab only appears after Steam restarts.",
      confirmLabel: "Restart now",
      cancelLabel: "Later",
    });
    confirm.mock.calls[0]?.[0].onConfirm();
    await settle();
    expect(restart).toHaveBeenCalledWith(false);
  });

  it("is the loader's confirmation, worded for turning the tab on", () => {
    const { library, first } = libraryWithModal();
    prompt(library).ask(true, Promise.resolve(true));
    expect(first()).toMatchObject({
      strTitle: "Restart Steam now?",
      strOKButtonText: "Restart now",
      strCancelButtonText: "Later",
    });
    expect(bodyText(first())).toBe("The Quick Access tab only appears after Steam restarts.");
  });

  it("restarts the client once the save is done, and closes", async () => {
    const { library, first, closed } = libraryWithModal();
    const { ask, restart } = prompt(library);
    let saved: (done: boolean) => void = () => {};
    ask(false, new Promise((done) => (saved = done)));
    expect(bodyText(first())).toBe("The Quick Access tab may stay visible until Steam restarts.");
    first().onOK();
    expect(closed).toHaveBeenCalledTimes(1);
    await settle();
    expect(restart).not.toHaveBeenCalled();
    saved(true);
    await settle();
    expect(restart).toHaveBeenCalledWith(false);
  });

  it("only closes on Later", async () => {
    const { library, first, closed } = libraryWithModal();
    const { ask, restart } = prompt(library);
    ask(true, Promise.resolve(true));
    first().onCancel();
    await settle();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(restart).not.toHaveBeenCalled();
  });

  it("restarts even when the save failed, as the save is over", async () => {
    const { library, first } = libraryWithModal();
    const { ask, restart } = prompt(library);
    ask(true, Promise.reject(new Error("refused")));
    first().onOK();
    await settle();
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it("shows nothing and throws nothing without the loader's modal helper", () => {
    const { ask, restart } = prompt({});
    expect(() => ask(true, Promise.resolve(true))).not.toThrow();
    expect(restart).not.toHaveBeenCalled();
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
