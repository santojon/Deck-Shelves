// The tiles of the client's own recents row and the app each one stands for. A tile carries no app
// id and no link to the app's page: only its art's address names the app.
import { positiveOf } from "../../client/values";
import type { CardLook } from "./appearance";
import { displayed } from "./place";

// The addresses the client and the store serve an app's art at.
const APP_ART = /\/(?:assets|apps)\/(\d+)\//;

/** The app a tile stands for, or undefined when its art does not tell, as the user's own does not. */
export const appOf = (tile: Element): number | undefined =>
  positiveOf(Number(APP_ART.exec(tile.querySelector("img")?.getAttribute("src") ?? "")?.[1]));

/** The row's tiles in the page's order; none while the row is out of the layout. */
export const tilesIn = (cards: CardLook, block: HTMLElement | undefined): HTMLElement[] =>
  block && displayed(block) ? cards.within(block) : [];

/** The apps the row shows now, in its order, each once. */
export function appsIn(cards: CardLook, block: HTMLElement | undefined): number[] {
  const apps = tilesIn(cards, block).flatMap((tile) => appOf(tile) ?? []);
  return Array.from(new Set(apps));
}

/** The tile of an app, or the row's first without one; undefined when the row has no such tile. */
export function tileIn(
  cards: CardLook,
  block: HTMLElement | undefined,
  appId?: number,
): HTMLElement | undefined {
  const tiles = tilesIn(cards, block);
  return appId === undefined ? tiles[0] : tiles.find((tile) => appOf(tile) === appId);
}
