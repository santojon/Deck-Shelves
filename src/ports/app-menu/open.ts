// The client's game menu opened at one element of the Home, drawn through the component that draws
// it for a tile.
import { type ComponentType, createElement, type ReactElement } from "react";
import { memberOf } from "../shape";

type Show = (menu: ReactElement, anchor: Element) => void;
type Component = ComponentType<Readonly<Record<string, unknown>>>;

/** What a tile gives the component, besides the app's overview; the component adds its own two. */
const TILE_PROPS = {
  client: "mostavailable",
  launchSource: 1000,
  bInGamepadUI: true,
  strCollectionId: "",
  hasCustomArtwork: undefined,
  onChangeArtwork: undefined,
};

export interface ClientMenu {
  readonly renderer: unknown;
  readonly overview: unknown;
  readonly anchor: Element;
  readonly show: Show;
}

/** Draws the client's game menu at the anchor; false when it could not. */
export function openClientMenu(menu: ClientMenu): boolean {
  if (typeof menu.renderer !== "function" || memberOf(menu.overview, "appid") === undefined)
    return false;
  const props = {
    ...TILE_PROPS,
    overview: menu.overview,
    ownerWindow: menu.anchor.ownerDocument.defaultView,
  };
  menu.show(createElement(menu.renderer as Component, props), menu.anchor);
  return true;
}
