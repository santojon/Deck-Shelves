// The games the client's own recent list shows, and the user's screenshots as the client's own
// screensaver settings allow them.
import type { Screenshot } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { itemsOf, positiveOf, textOf, tried } from "../../client/values";
import { memberOf, methodOf } from "../shape";
import { collectionOf } from "./collections";

const MOST = 30;
// The client is asked for this many rows at a time.
const PAGE = 100;
// The content descriptors the client's "general" setting leaves out.
const MATURE = [3, 4];

/** The apps of the client's recent collection, newest first. */
export function recentOf(collections: unknown): number[] {
  const shown = itemsOf(memberOf(collectionOf(collections, "recent"), "visibleApps"));
  return shown.flatMap((app) => positiveOf(memberOf(app, "appid")) ?? []);
}

type Allowed = "all" | "general" | "none";

function allowed(settings: unknown): Allowed {
  const stored = textOf(memberOf(memberOf(settings, "clientSettings"), "screensaver_settings"));
  const parsed: unknown = tried(() => JSON.parse(stored ?? "{}"));
  const mode = memberOf(memberOf(parsed, "gameslideshow"), "userscreenshots");
  return mode === "general" || mode === "none" ? mode : "all";
}

function mature(client: Client, appId: number): boolean {
  const overview = tried(() => methodOf(client.apps, "GetAppOverviewByAppID")?.(appId));
  const has = methodOf(memberOf(overview, "m_setContentDescriptors"), "has");
  return MATURE.some((descriptor) => has?.(descriptor) === true);
}

/**
 * Of the apps given, in their order, the ones the client's screensaver settings let screenshots
 * of be shown.
 */
export const screenshotsAllowedOf = (client: Client) => (appIds: readonly number[]) => {
  const mode = allowed(client.settings);
  if (mode === "none") return [];
  return appIds.filter((appId) => mode === "all" || !mature(client, appId));
};

// The client gives its own copies by a path under its local address.
const addressOf = (path: string) =>
  path.startsWith("https://") ? path : `https://steamloopback.host/${path}`;

function shotOf(row: unknown): Screenshot | undefined {
  const appId = positiveOf(memberOf(row, "nAppID"));
  const path = textOf(memberOf(row, "strUrl"));
  return appId === undefined || path === undefined ? undefined : { appId, address: addressOf(path) };
}

/** The reader of the user's screenshots, or none on a client without them. */
export function screenshotsOf(client: Client) {
  const shots = memberOf(client.steam, "Screenshots");
  const count = methodOf(shots, "GetAllAppsLocalScreenshotsCount");
  const range = methodOf(shots, "GetAllAppsLocalScreenshotsRange");
  if (!count || !range) return undefined;
  const page = async (start: number, total: number, mode: Allowed) => {
    const rows = itemsOf(await range(start, Math.min(total, start + PAGE) - 1));
    const read = rows.flatMap((row) => shotOf(row) ?? []);
    return mode === "all" ? read : read.filter((shot) => !mature(client, shot.appId));
  };
  const countFor = async (mode: Allowed) =>
    mode === "none" ? 0 : (positiveOf(await count()) ?? 0);
  return async (): Promise<Screenshot[]> => {
    const mode = allowed(client.settings);
    const total = await countFor(mode);
    const found: Screenshot[] = [];
    for (let start = 0; start < total && found.length < MOST; start += PAGE)
      found.push(...(await page(start, total, mode)));
    return found.slice(0, MOST);
  };
}
