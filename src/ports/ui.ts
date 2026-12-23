// The client's components for the core's screens, in the UI library's port shape. Each member
// comes from the first source that has it.
import type { Logger, UiPort } from "@deck-shelves/core";
import type { HostUiPort } from "@shelveslabs/ui";
import { type ComponentType, createElement } from "react";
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
  ],
  dialogs: ["open"],
  controls: ["ActionButton", "LabeledRow", "ToggleRow", "SliderRow", "TextInput"],
  page: ["ControlGroup"],
} as const;

type Family = keyof typeof MEMBERS;
const FAMILIES = Object.keys(MEMBERS) as Family[];

type ButtonProps = { readonly onClick?: (event?: unknown) => void };

// The library's button takes the pad's A apart from a click, so both call the same action.
function pressedButton(button: object | undefined) {
  if (!button) return undefined;
  const Button = button as ComponentType<ButtonProps & { onOKButton?: ButtonProps["onClick"] }>;
  return (props: ButtonProps) => createElement(Button, { ...props, onOKButton: props.onClick });
}

/** The loader's UI library as the last source: its focus target and table of the pad's buttons,
 *  used while the client has none mounted, the client's menu and its modal stack's opener, and
 *  the client's rows, buttons, fields, dropdown rows and sections, under the names the library
 *  gives them. Each but the button takes the props the UI library passes as they are. */
export function libraryComponents(library: unknown): HostUiPort {
  const take = (name: string) => {
    const value = memberOf(library, name);
    return isObject(value) ? value : undefined;
  };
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
    controls: {
      ActionButton: pressedButton(take("DialogButton")),
      LabeledRow: take("Field"),
      ToggleRow: take("ToggleField"),
      SliderRow: take("SliderField"),
      TextInput: take("TextField"),
    },
    page: { ControlGroup: take("PanelSection") },
  };
}

const firstWith = (family: Family, name: string, sources: readonly ComponentSource[]) =>
  sources
    .map((source) => memberOf(source.current()[family], name))
    .find((member) => member !== undefined);

function familyOf(
  family: Family,
  sources: readonly ComponentSource[],
  failed: ReadonlySet<string>,
) {
  const names = MEMBERS[family].filter((name) => !failed.has(`${family}.${name}`));
  return Object.fromEntries(names.map((name) => [name, firstWith(family, name, sources)]));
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

/** The port over the sources, in the order given, and what stops it following them. */
export function uiPort(react: unknown, sources: readonly ComponentSource[], log: Logger) {
  const failed = new Set<string>();
  const components: Record<string, unknown> = {};
  const listeners = new Set<() => void>();
  // The core keeps this one object, so the families are put on it anew.
  const refresh = () => {
    for (const family of FAMILIES) components[family] = familyOf(family, sources, failed);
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
