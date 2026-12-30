import type { HostUiPort } from "@shelveslabs/ui";
import { describe, expect, it, vi } from "vitest";
import {
  type ComponentSource,
  filledCodes,
  lentControls,
  libraryComponents,
  lookWhileLoaded,
  uiPort,
} from "../../ports/ui";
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
  DialogButton: Row,
  Field: Row,
  ToggleField: Row,
  SliderField: Row,
  TextField: Row,
  DropdownItem: Row,
  PanelSection: Row,
};

const NO_CONTROLS = {
  ...FULL_LIBRARY,
  DialogButton: undefined,
  Field: undefined,
  ToggleField: undefined,
  SliderField: undefined,
  TextField: undefined,
  DropdownItem: undefined,
  PanelSection: undefined,
};

const CONTROLS = ["DialogButton", "ToggleField", "SliderField", "TextField"];

// The library with each read of a member told to `read`.
const tellingLibrary = (read: (name: string) => void) =>
  new Proxy(FULL_LIBRARY, {
    get(target, name) {
      read(String(name));
      return Reflect.get(target, name);
    },
  });

describe("the loader's library as a source", () => {
  it("lends its focus target, its button table, its menu and its modal opener", () => {
    const port = libraryComponents(FULL_LIBRARY);
    expect(port.focus).toEqual({ FocusTarget: Row, buttonCodes: { OK: 1 } });
    expect(Object.keys(port)).toEqual(["focus", "choice", "dialogs", "controls", "page"]);
    expect(port.choice).toMatchObject({
      openMenu: expect.any(Function),
      ActionMenu: Row,
      ActionMenuItem: Row,
      ActionMenuBranch: Row,
      ActionMenuLine: Row,
    });
    expect(Object.keys(port.dialogs ?? {})).toEqual(["open"]);
  });

  it("lends its labeled rows, dropdown rows and sections", () => {
    const port = libraryComponents(FULL_LIBRARY);
    expect(port.controls).toEqual({ LabeledRow: Row });
    expect(port.choice).toMatchObject({ PickerRow: Row });
    expect(port.page).toEqual({ ControlGroup: Row });
  });

  it("calls the button's action on the pad's A as on a click", () => {
    const onClick = vi.fn();
    const Button = lentControls(FULL_LIBRARY).controls?.ActionButton as (props: object) => {
      type: unknown;
      props: Record<string, unknown>;
    };
    const drawn = Button({ onClick, disabled: true });
    expect(drawn.type).toBe(Row);
    expect(drawn.props).toEqual({ onClick, onOKButton: onClick, disabled: true });
  });

  it("lends no row, button or field the library lacks", () => {
    const port = libraryComponents(NO_CONTROLS);
    expect(Object.values(port.controls ?? {}).filter(Boolean)).toEqual([]);
    expect(Object.values(port.page ?? {}).filter(Boolean)).toEqual([]);
    expect(port.choice).toMatchObject({ PickerRow: undefined, ActionMenu: Row });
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

describe("the client's table of the pad's buttons", () => {
  const library = { ...FULL_LIBRARY, GamepadButton: { OK: 1, CANCEL: 2, TRIGGER_LEFT: 7 } };

  it("takes the loader's code for each button it leaves out, and no other", () => {
    const codes = filledCodes(() => ({ OK: 11, CANCEL: 2 }), library).current().focus?.buttonCodes;
    expect(codes).toEqual({ OK: 11, CANCEL: 2, TRIGGER_LEFT: 7 });
  });

  it("is one object until the client gives another", () => {
    let client: object | undefined = { OK: 1 };
    const source = filledCodes(() => client, library);
    const codes = () => source.current().focus?.buttonCodes;
    const first = codes();
    expect(codes()).toBe(first);
    client = { OK: 1, CANCEL: 2 };
    expect(codes()).not.toBe(first);
    client = undefined;
    expect(codes()).toBeUndefined();
  });

  it("stands as the client gives it where the loader's library has none", () => {
    expect(filledCodes(() => ({ OK: 1 }), null).current().focus?.buttonCodes).toEqual({ OK: 1 });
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

  it("takes no dialog frame from any source", () => {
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
      PickerRow: Row,
    });
    expect(components.controls?.ToggleRow).toBe(Row);
    expect(components.focus).toEqual({ FocusTarget: Row, moveTo: undefined, buttonCodes: undefined });
  });

  it("takes the rows the client has mounted first, and the library's where it has none", () => {
    const mounted = fixed({ controls: { ToggleRow: Other }, page: { ControlGroup: Other } });
    const lent = fixed(libraryComponents(FULL_LIBRARY));
    const components = componentsOf(uiPort({}, [mounted, lent], quietLog).port);
    expect(components.controls?.ToggleRow).toBe(Other);
    expect(components.page?.ControlGroup).toBe(Other);
    expect(components.controls?.LabeledRow).toBe(Row);
    expect(components.choice?.PickerRow).toBe(Row);
  });

  it("puts a lent row aside once it fails, and keeps the others", () => {
    const components = componentsOf(uiPort({}, [], quietLog, lentControls(FULL_LIBRARY)).port);
    components.reportFailure("controls.ToggleRow", "TypeError: no switch");
    expect(components.controls?.ToggleRow).toBeUndefined();
    expect(components.controls?.SliderRow).toBe(Row);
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

  it("tells its listeners after a member comes, changes or fails, until they leave", () => {
    let map: HostUiPort = {};
    let told = () => {};
    const source = {
      current: () => map,
      subscribe: (listener: () => void) => {
        told = listener;
        return () => {};
      },
    };
    const ui = uiPort(null, [source], quietLog);
    const components = componentsOf(ui.port) as ReturnType<typeof componentsOf> & {
      subscribe(listener: () => void): () => void;
    };
    const heard = vi.fn();
    const stop = components.subscribe(heard);
    map = { controls: { ToggleRow: Row } };
    told();
    map = { ...map, focus: { FocusTarget: Row } };
    told();
    components.reportFailure("controls.ToggleRow", "threw");
    stop();
    map = {};
    told();
    expect(heard).toHaveBeenCalledTimes(3);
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

  it("tells no listener after it stops", () => {
    const ui = uiPort({}, [], quietLog);
    const components = componentsOf(ui.port) as ReturnType<typeof componentsOf> & {
      subscribe(listener: () => void): () => void;
      reportFailure(path: string, detail: string): void;
    };
    const heard = vi.fn();
    components.subscribe(heard);
    ui.stop();
    components.reportFailure("controls.ToggleRow", "threw");
    expect(heard).not.toHaveBeenCalled();
  });
});

describe("the library's button, toggle, slider and text field", () => {
  it("are read as one is drawn, and not as the port is filled or told of a change", () => {
    const read = vi.fn();
    const library = tellingLibrary(read);
    const sources = [fixed({}), fixed(libraryComponents(library))];
    const components = componentsOf(uiPort({}, sources, quietLog, lentControls(library)).port);
    components.reportFailure("page.ControlGroup", "threw");
    const names = () => read.mock.calls.map(([name]) => name).filter((n) => CONTROLS.includes(n));
    expect(names()).toEqual([]);
    expect(components.controls?.ToggleRow).toBe(Row);
    expect(names()).toEqual(["ToggleField"]);
  });

  it("are left unread where the client has mounted its own", () => {
    const read = vi.fn();
    const own = { ActionButton: Other, ToggleRow: Other, SliderRow: Other, TextInput: Other };
    const atDraw = lentControls(tellingLibrary(read));
    const components = componentsOf(uiPort({}, [fixed({ controls: own })], quietLog, atDraw).port);
    expect(components.controls).toMatchObject(own);
    expect(read).not.toHaveBeenCalled();
  });

  it("stay the same components across notices, the wrapped button too", () => {
    const components = componentsOf(uiPort({}, [], quietLog, lentControls(FULL_LIBRARY)).port);
    const before = components.controls?.ActionButton;
    components.reportFailure("controls.TextInput", "threw");
    expect(before).toEqual(expect.any(Function));
    expect(components.controls?.ActionButton).toBe(before);
  });

  it("are none where the library lacks them or refuses the read", () => {
    const refusing = new Proxy(FULL_LIBRARY, {
      get() {
        throw new Error("refused");
      },
    });
    for (const library of [undefined, NO_CONTROLS, refusing]) {
      const components = componentsOf(uiPort({}, [], quietLog, lentControls(library)).port);
      expect(Object.values(components.controls ?? {}).filter(Boolean)).toEqual([]);
    }
  });
});

describe("the client's look while the plugin is loaded", () => {
  it("passes reads and notices through and drops every listener on stop", () => {
    const heard = new Set<Parameters<NonNullable<HostUiPort["clientLook"]>["subscribe"]>[0]>();
    const look = lookWhileLoaded({
      read: () => ({}),
      subscribe(listener) {
        heard.add(listener);
        return () => heard.delete(listener);
      },
    });
    expect(look.source.read()).toEqual({});
    const own = look.source.subscribe(() => {});
    look.source.subscribe(() => {});
    own();
    own();
    expect(heard.size).toBe(1);
    look.stop();
    expect(heard.size).toBe(0);
  });
});
