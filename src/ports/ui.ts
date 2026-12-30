// The client's components for the core's screens, in the UI library's port shape. Each member
// comes from the first source that has it.
import type { Logger, UiPort } from "@deck-shelves/core";
import type { HostUiPort } from "@shelveslabs/ui";
import { type ComponentType, createElement } from "react";
import { tried } from "../client/values";
import { isObject, memberOf, methodOf } from "./shape";

/** Where client components come from: its members now, and a notice when they change. */
export interface ComponentSource {
  current(): HostUiPort;
  subscribe?(listener: () => void): () => void;
}

// The members the core's screens read through the UI library; the port gives no other. Dialogs
// open on the client's modal stack, not held to the side panel's size, and a dropdown or a row's
// menu opens the client's own menu at its control, as the client's dropdowns do.
const MEMBERS = {
  focus: ["FocusTarget", "moveTo", "buttonCodes"],
  choice: [
    "openMenu",
    "ActionMenu",
    "ActionMenuItem",
    "ActionMenuBranch",
    "ActionMenuLine",
    "PickerRow",
    "initialItem",
  ],
  dialogs: ["open"],
  controls: ["ActionButton", "LabeledRow", "ToggleRow", "SliderRow", "TextInput"],
  page: ["ControlGroup"],
} as const;

interface MemberSources {
  readonly sources: readonly ComponentSource[];
  readonly atDraw: HostUiPort;
}

type Family = keyof typeof MEMBERS;
const FAMILIES = Object.keys(MEMBERS) as Family[];

type ButtonProps = { readonly onClick?: (event?: unknown) => void };

// The library's button takes the pad's A apart from a click, so both call the same action.
function pressedButton(button: object | undefined) {
  if (!button) return undefined;
  const Button = button as ComponentType<ButtonProps & { onOKButton?: ButtonProps["onClick"] }>;
  return (props: ButtonProps) => createElement(Button, { ...props, onOKButton: props.onClick });
}

function taken(library: unknown, name: string): object | undefined {
  const value = memberOf(library, name);
  return isObject(value) ? value : undefined;
}

// One answer kept for good: a button wrapped again would be another component, and the one on
// screen would leave with the focus.
function once<T>(read: () => T): () => T {
  let kept: { readonly value: T } | undefined;
  return () => {
    kept ??= { value: read() };
    return kept.value;
  };
}

/** The button, the toggle row, the slider row and the text input of the loader's UI library, each
 *  read off it when a screen draws it. A library that throws has none. */
export function lentControls(library: unknown): HostUiPort {
  const take = (name: string) => tried(() => taken(library, name));
  const button = once(() => pressedButton(take("DialogButton")));
  const toggle = once(() => take("ToggleField"));
  const slider = once(() => take("SliderField"));
  const text = once(() => take("TextField"));
  return {
    controls: {
      get ActionButton() {
        return button();
      },
      get ToggleRow() {
        return toggle();
      },
      get SliderRow() {
        return slider();
      },
      get TextInput() {
        return text();
      },
    },
  };
}

/** The loader's UI library as the last source: its focus target and table of the pad's buttons,
 *  used while the client has none mounted, the client's menu and its modal stack's opener, and
 *  the client's labeled rows, dropdown rows and sections, under the names the library gives
 *  them, with the props the UI library passes as they are. */
export function libraryComponents(library: unknown): HostUiPort {
  const take = (name: string) => taken(library, name);
  return {
    focus: { FocusTarget: take("Focusable"), buttonCodes: take("GamepadButton") },
    choice: {
      openMenu: methodOf(library, "showContextMenu"),
      ActionMenu: take("Menu"),
      ActionMenuItem: take("MenuItem"),
      ActionMenuBranch: take("MenuGroup"),
      ActionMenuLine: take("MenuSeparator"),
      PickerRow: take("DropdownItem"),
    },
    dialogs: { open: methodOf(library, "showModal") },
    controls: { LabeledRow: take("Field") },
    page: { ControlGroup: take("PanelSection") },
  };
}

/** The client's table of the pad's buttons, filled with the loader's code for each button it leaves
 *  out: on some builds the client names only the ones it is sure of. */
export function filledCodes(client: () => unknown, library: unknown): ComponentSource {
  const lent = taken(library, "GamepadButton");
  let from: unknown;
  let table: object | undefined;
  return {
    current() {
      const now = client();
      // The same table while the client's is the same: who reads it tells a change by the object.
      if (now !== from) [from, table] = [now, isObject(now) ? { ...lent, ...now } : undefined];
      return { focus: { buttonCodes: table } };
    },
  };
}

const firstWith = (family: Family, name: string, sources: readonly ComponentSource[]) =>
  sources
    .map((source) => memberOf(source.current()[family], name))
    .find((member) => member !== undefined);

// A member no source has goes in as the getter `atDraw` holds for it, unread until it is drawn.
function memberIn(family: Family, name: string, from: MemberSources): PropertyDescriptor {
  const value = firstWith(family, name, from.sources);
  const late = Object.getOwnPropertyDescriptor(from.atDraw[family] ?? {}, name);
  return value === undefined && late ? late : { value, enumerable: true };
}

function familyOf(family: Family, from: MemberSources, failed: ReadonlySet<string>) {
  const names = MEMBERS[family].filter((name) => !failed.has(`${family}.${name}`));
  const members = names.map((name) => [name, memberIn(family, name, from)]);
  return Object.defineProperties({}, Object.fromEntries(members));
}

type ClientLookSource = NonNullable<HostUiPort["clientLook"]>;

/** The client's look, whose subscriptions all end with `stop`, also those a root left up. */
export function lookWhileLoaded(look: ClientLookSource) {
  const removers = new Set<() => void>();
  const source: ClientLookSource = {
    read: () => look.read(),
    subscribe(listener) {
      const remove = look.subscribe(listener);
      const removeOnce = () => {
        if (removers.delete(removeOnce)) remove();
      };
      removers.add(removeOnce);
      return removeOnce;
    },
  };
  const stop = () => {
    for (const remove of [...removers]) remove();
  };
  return { source, stop };
}

/** The port over the sources, in the order given, and what stops it following them. A member none
 *  of them has comes from `atDraw`, whose getters are called only when a screen draws it. */
export function uiPort(
  react: unknown,
  sources: readonly ComponentSource[],
  log: Logger,
  atDraw: HostUiPort = {},
) {
  const failed = new Set<string>();
  const components: Record<string, unknown> = {};
  const listeners = new Set<() => void>();
  const from = { sources, atDraw };
  // The core keeps this one object, so the families are put on it anew.
  const refresh = () => {
    for (const family of FAMILIES) components[family] = familyOf(family, from, failed);
  };
  // The UI library draws its lent pieces again on a notice; its focus stops keep what they hold
  // and take a new focus target at their own next draw.
  const changed = () => {
    refresh();
    for (const listener of Array.from(listeners)) listener();
  };
  components.subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  // A member that threw while it was drawn stays off until the activation ends.
  components.reportFailure = (path: string, detail: string) => {
    if (failed.has(path)) return;
    failed.add(path);
    log.warn("a client component failed and was put aside", { path, detail });
    changed();
  };
  refresh();
  const stops = sources.map((source) => source.subscribe?.(changed));
  const port: UiPort = { components, react };
  return {
    port,
    /** Gives the library a member that is the edition's, not a client component. */
    lend(name: string, member: object) {
      components[name] = member;
    },
    stop() {
      for (const stop of stops) stop?.();
      listeners.clear();
    },
  };
}
