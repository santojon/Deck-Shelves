// @vitest-environment jsdom
import type { QuickAccessPanel } from "@deck-shelves/core";
import { act, createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BADGE_RULE } from "../../ports/home/theme-rules";
import { quickAccess } from "../../ports/quick-access";

let inView: (seen: boolean) => void = () => {};
// One per body drawn, in the order they were drawn.
let views: ((seen: boolean) => void)[] = [];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        inView = (seen) => tell([{ isIntersecting: seen }]);
        views.push(inView);
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  views = [];
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const panelOf = (name: string): QuickAccessPanel => ({
  title: name,
  iconMarkup: "<svg/>",
  icon: () => createElement("svg", { "data-icon": name }),
  titleRow: () => createElement("b", null, `${name} title`),
  content: () => createElement("p", null, `${name} body`),
});

async function mounted(parts: ReturnType<typeof quickAccess>) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () =>
    root.render(createElement(Fragment, null, parts.titleView, parts.content, parts.icon)),
  );
  return { container, root };
}

function hide(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("the panel in the loader's menu", () => {
  it("draws the panel put, the one that replaces it, then nothing", async () => {
    const parts = quickAccess();
    const { container } = await mounted(parts);
    const drawn = () => ["b", "p"].map((tag) => container.querySelector(tag)?.textContent);
    expect(drawn()).toEqual([undefined, undefined]);
    let removeFirst = () => {};
    await act(async () => {
      removeFirst = parts.port.panel(panelOf("first"));
    });
    expect(drawn()).toEqual(["first title", "first body"]);
    let removeSecond = () => {};
    await act(async () => {
      removeSecond = parts.port.panel(panelOf("second"));
    });
    // The first panel's remover comes late: the second stays.
    await act(async () => removeFirst());
    expect(drawn()).toEqual(["second title", "second body"]);
    await act(async () => removeSecond());
    expect(drawn()).toEqual([undefined, undefined]);
  });

  it("holds the corner and the badge colours a theme gives, in whatever page the menu draws in", async () => {
    const { container, root } = await mounted(quickAccess());
    const rules = Array.from(container.querySelectorAll("style"), (style) => style.textContent);
    expect(rules).toContain(":root { --sh-corner: var(--round-radius-size); }");
    expect(rules).toContain(BADGE_RULE);
    await act(async () => root.unmount());
  });

  it("fits the title row beside the back arrow: the box's width, no inset of its own, buttons the size of the client's", async () => {
    const parts = quickAccess();
    parts.port.panel(panelOf("titled"));
    const { container, root } = await mounted(parts);
    const box = container.querySelector(".deck-shelves-title");
    expect(box?.querySelector("b")?.textContent).toBe("titled title");
    const rule = box?.querySelector("style")?.textContent;
    expect(rule).toContain(".deck-shelves-title > .sh-root { flex: auto; min-width: 0; }");
    expect(rule).toContain(
      ".deck-shelves-title .ds-title-row { padding: 0; --sh-btn-h: 28px; --sh-look-btn-h: 28px; }",
    );
    await act(async () => root.unmount());
  });

  it("keeps the icon in the box the loader's list has no size for", async () => {
    const parts = quickAccess();
    parts.port.panel(panelOf("icon"));
    const { container } = await mounted(parts);
    const box = container.querySelector<HTMLElement>(".deck-shelves-list-icon");
    expect(box?.style.width).toBe("18px");
    expect(box?.querySelector("svg[data-icon]")).not.toBeNull();
  });

  it("says it is shown while the body is in view in a visible document", async () => {
    const parts = quickAccess();
    const heard: boolean[] = [];
    const stop = parts.port.subscribeShown((shown) => heard.push(shown));
    const { root } = await mounted(parts);
    await act(async () => inView(true));
    await act(async () => inView(true));
    await act(async () => hide(true));
    await act(async () => hide(false));
    await act(async () => inView(false));
    expect(heard).toEqual([true, false, true, false]);
    stop();
    await act(async () => inView(true));
    expect(heard).toHaveLength(4);
    await act(async () => root.unmount());
  });

  it("says it is not shown once the body leaves the menu", async () => {
    const parts = quickAccess();
    const heard: boolean[] = [];
    parts.port.subscribeShown((shown) => heard.push(shown));
    const { root } = await mounted(parts);
    await act(async () => inView(true));
    await act(async () => root.unmount());
    expect(heard).toEqual([true, false]);
  });
});

describe("the panel in the plugin's own tab", () => {
  async function drawnTab(parts: ReturnType<typeof quickAccess>) {
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () =>
      root.render(createElement(Fragment, null, parts.content, parts.tab.panel(), parts.tab.icon)),
    );
    return { container, root };
  }

  it("draws the same panel, its title row padded above the body, and its icon", async () => {
    const parts = quickAccess();
    parts.port.panel(panelOf("tab"));
    const { container, root } = await drawnTab(parts);
    expect(parts.tab.title()).toBe("tab");
    expect(container.querySelectorAll("p")).toHaveLength(2);
    const title = container.querySelector("b")?.parentElement;
    expect(title?.style.padding).toBe("8px 15px 10px");
    expect(title?.classList.contains("deck-shelves-title")).toBe(true);
    expect(container.querySelector(":scope > svg[data-icon]")).not.toBeNull();
    await act(async () => root.unmount());
  });

  it("names the tab after the plugin before a panel is put", () => {
    expect(quickAccess().tab.title()).toBe("Deck Shelves");
  });

  it("says it is shown while either body is, and not once both are gone", async () => {
    const parts = quickAccess();
    const heard: boolean[] = [];
    parts.port.subscribeShown((shown) => heard.push(shown));
    const { root } = await drawnTab(parts);
    const [menu, tab] = views;
    await act(async () => menu?.(true));
    await act(async () => tab?.(true));
    await act(async () => menu?.(false));
    expect([heard, parts.shown()]).toEqual([[true], true]);
    await act(async () => tab?.(false));
    expect([heard, parts.shown()]).toEqual([[true, false], false]);
    await act(async () => root.unmount());
  });

  it("draws what is given beside the body, told whether that body shows", async () => {
    const seen: boolean[] = [];
    const Side = ({ shown }: { anchor: HTMLElement; shown: boolean }) => {
      seen.push(shown);
      return createElement("aside", null, "column");
    };
    const parts = quickAccess(Side);
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => root.render(parts.content));
    await act(async () => inView(true));
    expect(container.querySelector("aside")?.textContent).toBe("column");
    expect(seen.at(-1)).toBe(true);
    await act(async () => root.unmount());
  });
});
