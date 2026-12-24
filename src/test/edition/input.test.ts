// @vitest-environment jsdom
import type { InputEvent } from "@deck-shelves/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clientOf } from "../../client/client";
import { buttonNames, inputPort } from "../../ports/input";
import { fakeHome } from "./fake-home";
import { quietLog } from "./fake-loader";

// The loader's table of the pad's buttons, as the seam numbers them.
const BUTTONS = {
  OK: 1,
  CANCEL: 2,
  SECONDARY: 3,
  OPTIONS: 4,
  BUMPER_LEFT: 5,
  BUMPER_RIGHT: 6,
  TRIGGER_LEFT: 7,
  TRIGGER_RIGHT: 8,
  DIR_UP: 9,
  DIR_DOWN: 10,
  DIR_LEFT: 11,
  DIR_RIGHT: 12,
  SELECT: 13,
  START: 14,
  LSTICK_CLICK: 15,
  RSTICK_CLICK: 16,
};

const homes: ReturnType<typeof fakeHome>[] = [];
const viewOf = (home: ReturnType<typeof fakeHome>) => home.view as Window & typeof globalThis;
afterEach(() => {
  for (const home of homes.splice(0)) home.close();
});

function bound(given: { running?: boolean; scope?: Record<string, unknown> } = {}) {
  const home = fakeHome();
  homes.push(home);
  const own = home.page.body.appendChild(home.page.createElement("div"));
  const state = { running: given.running === true };
  const scope = { SteamUIStore: home.store, ...given.scope };
  const made = inputPort(
    {
      client: clientOf(scope),
      codes: () => BUTTONS,
      gameRunning: () => state.running,
      own: (target) => target instanceof viewOf(home).Node && own.contains(target),
    },
    quietLog,
  );
  const heard: InputEvent[] = [];
  const stop = made.port.subscribe((event) => heard.push(event));
  const pad = (
    type: string,
    button: number,
    more: Record<string, unknown> = {},
    on: Element = home.page.body,
  ) =>
    on.dispatchEvent(
      new (viewOf(home).CustomEvent)(type, { bubbles: true, detail: { button, ...more } }),
    );
  const key = (type: string, init: KeyboardEventInit) =>
    home.page.body.dispatchEvent(
      new (viewOf(home).KeyboardEvent)(type, { bubbles: true, ...init }),
    );
  return { home, made, heard, stop, pad, key, state, own };
}

describe("the Input binding", () => {
  it("names the buttons the loader's table numbers, by the core's names", () => {
    const names = buttonNames(BUTTONS);
    expect([...names.values()]).toEqual(
      expect.arrayContaining([
        "A",
        "B",
        "X",
        "Y",
        "L1",
        "R1",
        "L2",
        "R2",
        "L3",
        "R3",
        "VIEW",
        "MENU",
      ]),
    );
    expect(names.get(9)).toBe("DPAD_UP");
    expect(buttonNames(undefined).size).toBe(0);
  });

  it("tells each press and release of the pad with its number and name", () => {
    const { heard, pad } = bound();
    pad("vgp_onbuttondown", 5);
    pad("vgp_onbuttonup", 5);
    expect(heard).toEqual([
      { device: "controller", button: 5, name: "L1", pressed: true },
      { device: "controller", button: 5, name: "L1", pressed: false },
    ]);
  });

  it("tells a button the table does not name by its number alone", () => {
    const { heard, pad } = bound();
    pad("vgp_onbuttondown", 27);
    expect(heard).toEqual([{ device: "controller", button: 27, pressed: true }]);
  });

  it("does not tell the repeats of a held button", () => {
    const { heard, pad } = bound();
    pad("vgp_onbuttondown", 1);
    pad("vgp_onbuttondown", 1, { is_repeat: true });
    expect(heard).toHaveLength(1);
  });

  it("tells each key with its code, its repeat and the modifiers held", () => {
    const { heard, key } = bound();
    key("keydown", { code: "KeyF", ctrlKey: true, shiftKey: true });
    key("keydown", { code: "KeyF", repeat: true });
    key("keyup", { code: "KeyF" });
    key("keydown", { code: "" });
    expect(heard).toEqual([
      {
        device: "keyboard",
        code: "KeyF",
        pressed: true,
        repeat: false,
        modifiers: { ctrl: true, shift: true, alt: false, meta: false },
      },
      expect.objectContaining({ code: "KeyF", pressed: true, repeat: true }),
      expect.objectContaining({ code: "KeyF", pressed: false }),
    ]);
  });

  it("tells nothing while a game runs", () => {
    const { heard, pad, key, state } = bound({ running: true });
    pad("vgp_onbuttondown", 1);
    key("keydown", { code: "KeyA" });
    state.running = false;
    pad("vgp_onbuttondown", 2);
    expect(heard).toEqual([expect.objectContaining({ button: 2 })]);
  });

  it("leaves a press on the plugin's own cards to them, and still tells its keys", () => {
    const { heard, pad, own, home } = bound();
    const card = own.appendChild(home.page.createElement("div"));
    pad("vgp_onbuttondown", 5, {}, card);
    card.dispatchEvent(
      new (viewOf(home).KeyboardEvent)("keydown", { bubbles: true, code: "KeyS" }),
    );
    expect(heard).toEqual([expect.objectContaining({ device: "keyboard", code: "KeyS" })]);
  });

  it("tells the sticks' clicks on the plugin's own cards, which have no name for them", () => {
    const { heard, pad, own, home } = bound();
    const card = own.appendChild(home.page.createElement("div"));
    for (const button of [15, 16, 3, 29]) pad("vgp_onbuttondown", button, {}, card);
    expect(heard).toEqual([
      { device: "controller", button: 15, name: "L3", pressed: true },
      { device: "controller", button: 16, name: "R3", pressed: true },
    ]);
  });

  it("stops listening on the client's window once nobody listens", () => {
    const { home, heard, stop, pad, made } = bound();
    const spy = vi.spyOn(home.view, "removeEventListener");
    const second = made.port.subscribe(() => {});
    stop();
    stop();
    expect(spy).not.toHaveBeenCalled();
    second();
    expect(spy).toHaveBeenCalledTimes(4);
    pad("vgp_onbuttondown", 1);
    expect(heard).toEqual([]);
  });

  it("moves to the window the client draws its controller interface in now", () => {
    const { heard, home, made } = bound();
    const next = fakeHome();
    homes.push(next);
    home.store.WindowStore.GamepadUIMainWindowInstance =
      next.store.WindowStore.GamepadUIMainWindowInstance;
    made.follow();
    home.page.body.dispatchEvent(
      new (viewOf(home).CustomEvent)("vgp_onbuttondown", { detail: { button: 1 } }),
    );
    next.page.body.dispatchEvent(
      new (viewOf(next).CustomEvent)("vgp_onbuttondown", { detail: { button: 2 } }),
    );
    expect(heard).toEqual([expect.objectContaining({ button: 2, name: "B" })]);
  });

  it("gives no keyboard where the client has no call that shows it", () => {
    expect(bound().made.port.keyboard).toBeUndefined();
  });
});

describe("the on-screen keyboard", () => {
  function withKeyboard() {
    const asked: string[] = [];
    const input: Record<string, (mode?: number) => unknown> = {
      OpenGamepadKeyboard: (mode) => void asked.push(`open ${mode}`),
      ShowGamepadKeyboard: () => void asked.push("show"),
      DismissGamepadKeyboard: () => void asked.push("dismiss"),
      HideGamepadKeyboard: () => void asked.push("hide"),
    };
    const made = bound({ scope: { SteamClient: { Input: input } } });
    const keyboard = made.made.port.keyboard;
    if (!keyboard) throw new Error("no keyboard");
    return { ...made, keyboard, asked, input };
  }

  it("is shown as the client shows it, through each call until one answers", () => {
    const { keyboard, asked, input } = withKeyboard();
    keyboard.show();
    expect(asked).toEqual(["open 0", "show"]);
    asked.length = 0;
    input.OpenGamepadKeyboard = (mode) => asked.push(`open ${mode}`);
    keyboard.show();
    expect(asked).toEqual(["open 0"]);
  });

  // The client's keyboard over its controller interface's window, recording what it was asked.
  function manager(asked: string[]) {
    const keyboard = {
      ShowVirtualKeyboard: () => void asked.push("shown"),
      DelayHideVirtualKeyboard: () => void asked.push("hidden later"),
    };
    return {
      CreateVirtualKeyboardRef: () => keyboard,
      SetVirtualKeyboardHidden: () => void asked.push("hidden"),
    };
  }

  it("is shown for a field by the client's keyboard, and goes once the field lets the focus go", () => {
    const { keyboard, asked, home } = withKeyboard();
    Object.assign(home.store.WindowStore.GamepadUIMainWindowInstance, {
      m_VirtualKeyboardManager: manager(asked),
    });
    const field = home.page.body.appendChild(home.page.createElement("input"));
    field.focus();
    keyboard.show(field);
    expect(asked).toEqual(["shown"]);
    field.blur();
    field.focus();
    field.blur();
    expect(asked).toEqual(["shown", "hidden later"]);
    keyboard.hide();
    expect(asked).toEqual(["shown", "hidden later", "hidden", "dismiss", "hide"]);
  });

  it("is shown for a field as the client shows it for none, without its keyboard", () => {
    const { keyboard, asked, home } = withKeyboard();
    keyboard.show(home.page.body.appendChild(home.page.createElement("input")));
    expect(asked).toEqual(["open 0", "show"]);
  });

  it("is there with the client's keyboard alone", () => {
    const home = fakeHome();
    homes.push(home);
    Object.assign(home.store.WindowStore.GamepadUIMainWindowInstance, {
      m_VirtualKeyboardManager: manager([]),
    });
    const client = clientOf({ SteamUIStore: home.store });
    const port = inputPort({ client, codes: () => undefined, gameRunning: () => false, own: () => false }, quietLog);
    expect(port.port.keyboard).toBeDefined();
  });

  it("is hidden by every call that may hide it, the field it typed in let go", () => {
    const { keyboard, asked, home } = withKeyboard();
    const field = home.page.body.appendChild(home.page.createElement("input"));
    field.focus();
    keyboard.hide();
    expect(asked).toEqual(["dismiss", "hide"]);
    expect(home.page.activeElement).not.toBe(field);
  });

  it("takes the keys it sends while asked, and gives them back only while they are its own", () => {
    const { keyboard, home } = withKeyboard();
    const manager = {
      m_fnVROnTextEnteredOverride: undefined as unknown,
      SetVRKeyboardOnTextEnteredOverride(handler: unknown) {
        this.m_fnVROnTextEnteredOverride = handler;
      },
    };
    Object.assign(home.store.WindowStore.GamepadUIMainWindowInstance, {
      m_VirtualKeyboardManager: manager,
    });
    const keys: string[] = [];
    const giveBack = keyboard.take?.((key) => keys.push(key));
    (manager.m_fnVROnTextEnteredOverride as (key: string) => void)("a");
    expect(keys).toEqual(["a"]);
    giveBack?.();
    expect(manager.m_fnVROnTextEnteredOverride).toBeNull();

    const again = keyboard.take?.(() => {});
    const another = () => {};
    manager.SetVRKeyboardOnTextEnteredOverride(another);
    again?.();
    expect(manager.m_fnVROnTextEnteredOverride).toBe(another);
  });

  it("takes nothing where the client has no way to", () => {
    const { keyboard } = withKeyboard();
    expect(() => keyboard.take?.(() => {})()).not.toThrow();
  });
});
