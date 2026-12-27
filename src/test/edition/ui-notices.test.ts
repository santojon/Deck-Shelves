// @vitest-environment jsdom
import { type HostUiPort, ShFocusable, ShProvider, ShToggleRow } from "@shelveslabs/ui";
import { act, createElement, type ReactNode, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lentControls, uiPort } from "../../ports/ui";
import { quietLog } from "./fake-loader";

beforeEach(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function changingSource() {
  let map: HostUiPort = {};
  let told = () => {};
  return {
    source: {
      current: () => map,
      subscribe: (listener: () => void) => {
        told = listener;
        return () => {};
      },
    },
    give(next: HostUiPort) {
      map = next;
      told();
    },
  };
}

async function drawn(components: object, children: ReactNode) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () =>
    root.render(createElement(ShProvider, { pluginId: "test", ui: components, children })),
  );
  return { container, root };
}

const Client = (tag: string) => (props: { children?: ReactNode }) =>
  createElement("i", { [`data-${tag}`]: "" }, props.children);

describe("the UI port's notices", () => {
  it("bring the client's row into a root already drawn", async () => {
    const changing = changingSource();
    const ui = uiPort(null, [changing.source], quietLog);
    const row = createElement(ShToggleRow, { label: "Shelves", checked: true, onChange() {} });
    const { container, root } = await drawn(ui.port.components, row);
    expect(container.querySelector("[data-row]")).toBeNull();
    await act(async () => changing.give({ controls: { ToggleRow: Client("row") } }));
    expect(container.querySelector("[data-row]")).not.toBeNull();
    await act(async () => root.unmount());
  });

  it("bring the client's row into a focus stop and leave the rest it holds mounted", async () => {
    const changing = changingSource();
    const ui = uiPort(null, [changing.source], quietLog);
    let mounts = 0;
    function Shelf() {
      const [mount] = useState(() => ++mounts);
      return createElement("p", null, `shelf ${mount}`);
    }
    const library = Client("library");
    const controls = { ToggleRow: Client("row") };
    changing.give({ focus: { FocusTarget: library } });
    const row = createElement(ShToggleRow, { label: "Shelves", checked: true, onChange() {} });
    const children = [
      createElement(Shelf, { key: "shelf" }),
      createElement("div", { key: "row" }, row),
    ];
    const stop = createElement(ShFocusable, { onActivate() {}, children });
    const { container, root } = await drawn(ui.port.components, stop);
    await act(async () => changing.give({ focus: { FocusTarget: library }, controls }));
    await act(async () => changing.give({ focus: { FocusTarget: Client("client") }, controls }));
    const shelf = container.querySelector("[data-library] p")?.textContent;
    expect([mounts, shelf]).toEqual([1, "shelf 1"]);
    expect(container.querySelector("[data-library] [data-row]")).not.toBeNull();
    await act(async () => root.unmount());
  });

  it("draw the client's toggle in place of the library's, the focus on the same row", async () => {
    const changing = changingSource();
    const Toggle = (props: { label?: ReactNode }) =>
      createElement("button", { type: "button", "data-toggle": "" }, props.label);
    const read = vi.fn(() => Toggle);
    const library = Object.defineProperty({}, "ToggleField", { get: read });
    const ui = uiPort(null, [changing.source], quietLog, lentControls(library));
    expect(read).not.toHaveBeenCalled();
    const row = createElement(ShToggleRow, { label: "Shelves", checked: true, onChange() {} });
    const { container, root } = await drawn(ui.port.components, row);
    const toggle = container.querySelector<HTMLElement>("[data-toggle]");
    expect(read).toHaveBeenCalledTimes(1);
    toggle?.focus();
    await act(async () => changing.give({ controls: { ToggleRow: Toggle } }));
    expect(container.querySelector("[data-toggle]")).toBe(document.activeElement);
    expect(document.activeElement).toBe(toggle);
    expect(read).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });
});
