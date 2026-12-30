// The core's entries as the client's own menu elements, and how the plugin's elements are told
// apart from the client's and other parties' in a menu's list: by the key every one of them has.
import type { AppMenuEntry } from "@deck-shelves/core";
import { MENU_INITIAL_ITEM } from "@open-gaming-tools/steam/engine";
import { type ComponentType, createElement, type ReactElement } from "react";
import { memberOf } from "../shape";

/** The start of every key the plugin gives an element of a menu. */
export const PLUGIN_KEY_PREFIX = "ds-";

const keyOf = (id: string) => (id.startsWith(PLUGIN_KEY_PREFIX) ? id : `${PLUGIN_KEY_PREFIX}${id}`);

/** The client's components a menu is built from. */
export interface ItemParts {
  readonly entry?: unknown;
  readonly submenu?: unknown;
  readonly separator?: unknown;
}

type Component = ComponentType<Readonly<Record<string, unknown>>>;

/** Whether an element of a menu is one of the plugin's. */
export function isOwn(element: unknown): boolean {
  const key = memberOf(element, "key");
  return typeof key === "string" && key.startsWith(PLUGIN_KEY_PREFIX);
}

/** Takes the plugin's elements out of a menu's list, in place; the rest keeps its order. */
export function removeOwn(list: unknown[]): void {
  for (let at = list.length - 1; at >= 0; at--) if (isOwn(list[at])) list.splice(at, 1);
}

// Only inside a submenu: the menu's first level starts where the client starts it.
function itemOf(entry: AppMenuEntry, parts: ItemParts, nested = false): ReactElement[] {
  const { submenu } = parts;
  const start = nested && entry.initial ? MENU_INITIAL_ITEM : {};
  const key = keyOf(entry.id);
  if (!entry.children) {
    const props = { ...start, key, onSelected: entry.onSelect, disabled: entry.disabled };
    return [createElement(parts.entry as Component, props, entry.label)];
  }
  if (!submenu) return [];
  const children = entry.children.flatMap((child) => itemOf(child, parts, true));
  return [createElement(submenu as Component, { ...start, key, label: entry.label }, ...children)];
}

/** The entries as the client's elements, in order; none without the client's entry component. */
export function elementsOf(entries: readonly AppMenuEntry[], parts: ItemParts): ReactElement[] {
  return parts.entry ? entries.flatMap((entry) => itemOf(entry, parts)) : [];
}

/** The plugin's separator, or nothing without the client's component for it. */
export const separatorOf = (parts: ItemParts): ReactElement | undefined =>
  parts.separator
    ? createElement(parts.separator as Component, { key: `${PLUGIN_KEY_PREFIX}separator` })
    : undefined;
