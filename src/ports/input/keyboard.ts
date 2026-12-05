// The client's on-screen keyboard: shown for the field that holds the focus, whose keys the client
// then types into it, or as the client shows it for none; hidden; and the keys it sends taken while
// the plugin asks, for a field the plugin edits itself.
import type { Logger, OnScreenKeyboard } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { isField } from "../../client/focus";
import { mainWindowOf } from "../../client/windows";
import { guarded, isObject, memberOf, methodOf } from "../shape";

type Call = readonly [string, ...unknown[]];

// The calls that show it, tried in turn until one answers.
const SHOWS: readonly Call[] = [["OpenGamepadKeyboard", 0], ["ShowGamepadKeyboard"]];
// Every call that may hide it: some only say that it was closed.
const HIDES: readonly Call[] = [
  ["ModalKeyboardDismissed"],
  ["StandaloneKeyboardDismissed"],
  ["DismissGamepadKeyboard"],
  ["CloseGamepadKeyboard"],
  ["HideGamepadKeyboard"],
];

// The scripting object of the plugin's own context, and the one of the controller interface's
// window.
function inputsOf(client: Client): object[] {
  const own = memberOf(client.steam, "Input");
  const main = memberOf(memberOf(mainWindowOf(client)?.view, "SteamClient"), "Input");
  const found = [own, main].filter(isObject);
  return found.filter((input, at) => found.indexOf(input) === at);
}

const callsOf = (client: Client, calls: readonly Call[]) =>
  inputsOf(client).flatMap((input) =>
    calls.flatMap(([name, ...args]) => {
      const call = methodOf(input, name);
      return call ? [{ name, run: () => call(...args) }] : [];
    }),
  );

const answers = (log: Logger) => (call: { name: string; run: () => unknown }) =>
  guarded(log, `the client refused ${call.name}`, call.run) !== undefined;

// The keyboard the controller interface's window shows for its focused field, in any window.
const managerOf = (client: Client) => mainWindowOf(client)?.keyboard;

const isElement = (value: unknown): value is HTMLElement =>
  isObject(value) && typeof memberOf(value, "addEventListener") === "function";

// The keyboard comes up for the field and goes once the field lets the focus go.
function showFor(client: Client, log: Logger, field: HTMLElement): boolean {
  const create = methodOf(managerOf(client), "CreateVirtualKeyboardRef");
  const keyboard = create && guarded(log, "the keyboard was not made", () => create({}));
  const show = methodOf(keyboard, "ShowVirtualKeyboard");
  if (!show) return false;
  guarded(log, "the client refused its keyboard", show);
  const hide = methodOf(keyboard, "DelayHideVirtualKeyboard");
  if (hide) field.addEventListener("blur", () => guarded(log, "the keyboard stayed", hide), { once: true });
  return true;
}

function hide(client: Client, log: Logger): void {
  const active = mainWindowOf(client)?.view.document.activeElement ?? null;
  if (isField(active)) active.blur();
  const hidden = methodOf(managerOf(client), "SetVirtualKeyboardHidden");
  if (hidden) guarded(log, "the keyboard stayed", hidden);
  for (const call of callsOf(client, HIDES)) answers(log)(call);
}

function take(client: Client, log: Logger, listener: (key: string) => void): () => void {
  const manager = managerOf(client);
  const override = methodOf(manager, "SetVRKeyboardOnTextEnteredOverride");
  if (!override) return () => {};
  const handler = (key: unknown) => listener(String(key ?? ""));
  guarded(log, "the keyboard's keys were not taken", () => override(handler));
  // Another may have taken them since: those are left to it.
  return () => {
    if (memberOf(manager, "m_fnVROnTextEnteredOverride") !== handler) return;
    guarded(log, "the keyboard's keys were not given back", () => override(null));
  };
}

const shows = (client: Client) =>
  methodOf(managerOf(client), "CreateVirtualKeyboardRef") !== undefined ||
  callsOf(client, SHOWS).length > 0;

/** The keyboard, or undefined where the client has no call that shows it. */
export function keyboardOf(client: Client, log: Logger): OnScreenKeyboard | undefined {
  if (!shows(client)) return undefined;
  return {
    show(field) {
      if (isElement(field) && showFor(client, log, field)) return;
      callsOf(client, SHOWS).some(answers(log));
    },
    hide: () => hide(client, log),
    take: (listener) => take(client, log, listener),
  };
}
