import type { HostUiPort } from "@shelveslabs/ui";
import { describe, expect, it, vi } from "vitest";
import { type ComponentSource, libraryComponents, uiPort } from "../../ports/ui";
import { quietLog } from "./fake-loader";

const Row = () => null;
const Other = () => null;
const fixed = (port: HostUiPort): ComponentSource => ({ current: () => port });
const componentsOf = (port: ReturnType<typeof uiPort>["port"]) =>
  port.components as HostUiPort & { reportFailure(path: string, detail: string): void };

const FULL_LIBRARY = {
  Focusable: Row,
  GamepadButton: { OK: 1 },
  showContextMenu: () => {},
  Menu: Row,
  MenuItem: Row,
  MenuGroup: Row,
  MenuSeparator: Row,
  showModal: () => ({ Close() {} }),
  ConfirmModal: Row,
  ToggleField: Row,
};

describe("the loader's library as a source", () => {
  it("lends its focus target, its button table, its menu and its modal opener", () => {
    const port = libraryComponents(FULL_LIBRARY);
    expect(port.focus).toEqual({ FocusTarget: Row, buttonCodes: { OK: 1 } });
    expect(Object.keys(port)).toEqual(["focus", "choice", "dialogs"]);
    expect(port.choice).toEqual({
      openMenu: expect.any(Function),
      ActionMenu: Row,
      ActionMenuItem: Row,
      ActionMenuBranch: Row,
      ActionMenuLine: Row,
    });
    expect(Object.keys(port.dialogs ?? {})).toEqual(["open"]);
  });

  it("opens the client's menu at the control it is given", () => {
    const showContextMenu = vi.fn();
    const openMenu = libraryComponents({ ...FULL_LIBRARY, showContextMenu }).choice?.openMenu;
    openMenu?.("menu", "control");
    expect(showContextMenu).toHaveBeenCalledWith("menu", "control");
  });

  it("opens a dialog on the library's modal stack", () => {
    const showModal = vi.fn(() => ({ Close() {} }));
    const open = libraryComponents({ ...FULL_LIBRARY, showModal }).dialogs?.open;
    open?.("dialog");
    expect(showModal).toHaveBeenCalledWith("dialog");
  });

  it("leaves out a member the library lacks or holds as something else", () => {
    const port = libraryComponents({ ...FULL_LIBRARY, GamepadButton: undefined, Focusable: "row" });
    expect(port.focus).toEqual({ FocusTarget: undefined, buttonCodes: undefined });
    expect(libraryComponents(null).choice?.openMenu).toBeUndefined();
    expect(libraryComponents({ ...FULL_LIBRARY, showModal: "modal" }).dialogs?.open).toBeUndefined();
    expect(libraryComponents({ ...FULL_LIBRARY, Menu: undefined }).choice?.ActionMenu).toBeUndefined();
  });
});

describe("the UI port", () => {
  it("takes each member from the first source that has it", () => {
    const moveTo = () => true;
    const own = fixed({ focus: { moveTo } });
    const mounted = fixed({ focus: { FocusTarget: Row } });
    const lent = fixed({ focus: { FocusTarget: Other, buttonCodes: { OK: 1 } } });
    const { focus } = componentsOf(uiPort({}, [own, mounted, lent], quietLog).port);
    expect(focus).toEqual({ FocusTarget: Row, moveTo, buttonCodes: { OK: 1 } });
  });

  it("uses the library's focus members while the client's are absent", () => {
    const empty = fixed({});
    const lent = fixed(libraryComponents({ ...FULL_LIBRARY, Focusable: Other }));
    const { focus } = componentsOf(uiPort({}, [empty, lent], quietLog).port);
    expect(focus).toEqual({ FocusTarget: Other, moveTo: undefined, buttonCodes: { OK: 1 } });
  });

  it("gives the focus family, the menu and the modal opener alone: dialogs and rows are the UI library's own", () => {
    const open = () => {};
    const openMenu = () => {};
    const source = fixed({
      focus: { FocusTarget: Row },
      dialogs: { open, ConfirmPrompt: Row },
      choice: {
        openMenu,
        ActionMenu: Row,
        ActionMenuItem: Other,
        ActionMenuLine: Row,
        PickerRow: Row,
      },
      controls: { ToggleRow: Row },
    });
    const components = componentsOf(uiPort({}, [source], quietLog).port);
    expect(components.dialogs).toEqual({ open });
    expect(components.choice).toEqual({
      openMenu,
      ActionMenu: Row,
      ActionMenuItem: Other,
      ActionMenuBranch: undefined,
      ActionMenuLine: Row,
    });
    expect(components.controls).toBeUndefined();
    expect(components.focus).toEqual({ FocusTarget: Row, moveTo: undefined, buttonCodes: undefined });
  });

  it("puts a member that failed aside for every source, and logs it once", () => {
    const warn = vi.fn();
    const sources = [fixed({ focus: { FocusTarget: Row } }), fixed({ focus: { FocusTarget: Other } })];
    const components = componentsOf(uiPort({}, sources, { ...quietLog, warn }).port);
    components.reportFailure("focus.FocusTarget", "TypeError: no target");
    components.reportFailure("focus.FocusTarget", "TypeError: no target");
    expect(components.focus?.FocusTarget).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("follows a source whose members change, on the object the core keeps", () => {
    let map: HostUiPort = {};
    const listeners = new Set<() => void>();
    const live: ComponentSource = {
      current: () => map,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const ui = uiPort({}, [fixed({}), live], quietLog);
    const components = componentsOf(ui.port);
    map = { focus: { FocusTarget: Row } };
    for (const listener of listeners) listener();
    expect(components.focus?.FocusTarget).toBe(Row);
    ui.stop();
    expect(listeners.size).toBe(0);
  });
});
