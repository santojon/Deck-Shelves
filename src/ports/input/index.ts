// Every press of the pad and every key the controller interface gets, while no game runs, and the
// client's on-screen keyboard. A press on the plugin's own cards is left to them: the core hears
// those from the cards. A button the table of codes does not name comes with its number alone.
import type { ControllerButton, InputEvent, InputPort, Logger } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { listeners } from "../../client/notices";
import { numberOf } from "../../client/values";
import { onMainWindow } from "../../client/windows";
import { memberOf } from "../shape";
import { keyboardOf } from "./keyboard";

const DOWN = "vgp_onbuttondown";
const UP = "vgp_onbuttonup";
const KEYS = ["keydown", "keyup"];

// The client's names for the pad's buttons, and the core's.
const NAMES: Readonly<Record<string, ControllerButton>> = {
  OK: "A",
  CANCEL: "B",
  SECONDARY: "X",
  OPTIONS: "Y",
  BUMPER_LEFT: "L1",
  BUMPER_RIGHT: "R1",
  TRIGGER_LEFT: "L2",
  TRIGGER_RIGHT: "R2",
  LSTICK_CLICK: "L3",
  RSTICK_CLICK: "R3",
  SELECT: "VIEW",
  START: "MENU",
  DIR_UP: "DPAD_UP",
  DIR_DOWN: "DPAD_DOWN",
  DIR_LEFT: "DPAD_LEFT",
  DIR_RIGHT: "DPAD_RIGHT",
};

// A card has no name for these, so the core hears them here on the plugin's own cards too.
const isStickClick = (press: InputEvent | undefined) =>
  press?.device === "controller" && (press.name === "L3" || press.name === "R3");

/** The core's name of each button the table numbers. */
export function buttonNames(table: unknown): ReadonlyMap<number, ControllerButton> {
  const named = Object.entries(NAMES).flatMap(([name, button]) => {
    const code = numberOf(memberOf(table, name));
    return code === undefined ? [] : [[code, button] as const];
  });
  return new Map(named);
}

function pressOf(
  event: Event,
  names: ReadonlyMap<number, ControllerButton>,
): InputEvent | undefined {
  const detail = memberOf(event, "detail");
  const button = numberOf(memberOf(detail, "button"));
  // A held button repeats its press: only the first one is a press.
  if (button === undefined || memberOf(detail, "is_repeat") === true) return undefined;
  const name = names.get(button);
  return { device: "controller", button, ...(name ? { name } : {}), pressed: event.type === DOWN };
}

const flag = (event: Event, name: string) => memberOf(event, name) === true;

function keyOf(event: Event): InputEvent | undefined {
  const code = memberOf(event, "code");
  if (typeof code !== "string" || code === "") return undefined;
  return {
    device: "keyboard",
    code,
    pressed: event.type === "keydown",
    repeat: flag(event, "repeat"),
    modifiers: {
      ctrl: flag(event, "ctrlKey"),
      shift: flag(event, "shiftKey"),
      alt: flag(event, "altKey"),
      meta: flag(event, "metaKey"),
    },
  };
}

// A call that runs once, however often it is made.
function once(run: () => void): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    run();
  };
}

function inputOf(event: Event, from: InputSources, names: ReadonlyMap<number, ControllerButton>) {
  if (from.gameRunning()) return undefined;
  if (KEYS.includes(event.type)) return keyOf(event);
  const press = pressOf(event, names);
  return from.own(event.target) && !isStickClick(press) ? undefined : press;
}

export interface InputSources {
  readonly client: Client;
  /** The table of the pad's buttons the UI port holds now. */
  readonly codes: () => unknown;
  /** Whether a game runs now: nothing is told then. */
  readonly gameRunning: () => boolean;
  /** Whether an element is one of the plugin's own, whose presses the core hears itself. */
  readonly own: (target: EventTarget | null) => boolean;
}

/** The port, what moves it to the client's window of now, and what stops it. */
export function inputPort(from: InputSources, log: Logger) {
  const heard = listeners<InputEvent>(log);
  // The names are made again only when the port holds another table.
  let table: unknown;
  let names = buttonNames(undefined);
  const namesNow = () => {
    const now = from.codes();
    if (now !== table) [table, names] = [now, buttonNames(now)];
    return names;
  };
  let count = 0;
  const told = (event: Event) => {
    const input = inputOf(event, from, namesNow());
    if (input) heard.tell(input);
  };
  const window = onMainWindow(from.client, [DOWN, UP, ...KEYS], told, log);
  const keyboard = keyboardOf(from.client, log);
  const port: InputPort = {
    subscribe(listener) {
      const off = heard.add(listener);
      count += 1;
      window.follow();
      return once(() => {
        off();
        count -= 1;
        if (count === 0) window.stop();
      });
    },
    ...(keyboard ? { keyboard } : {}),
  };
  return {
    port,
    /** The client may draw its controller interface in a new window. */
    follow(): void {
      if (count > 0) window.follow();
    },
    stop: window.stop,
  };
}
