// The games the client's own recent list shows, and the user's screenshots as the client's own
// screensaver settings allow them.
import type { Screenshot } from "@deck-shelves/core";
import type { Screenshot as ClientShot } from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { positiveOf } from "../../client/values";

const MOST = 30;
// The client is asked for this many rows at a time.
export const PAGE = 100;
// The content descriptors the client's "general" setting leaves out.
const MATURE = [3, 4];

/** The apps of the client's recent collection, newest first. */
export function recentOf(client: Pick<Client, "collections">): number[] {
  const shown = client.collections.collection("recent")?.visibleAppIds ?? [];
  return shown.flatMap((appId) => positiveOf(appId) ?? []);
}

type Allowed = "all" | "general" | "none";

function allowed(client: Pick<Client, "settings">): Allowed {
  const mode = client.settings.slideshowScreenshots();
  return mode === "general" || mode === "none" ? mode : "all";
}

function mature(client: Client, appId: number): boolean {
  const descriptors = client.apps.overview(appId)?.contentDescriptors ?? [];
  return MATURE.some((descriptor) => descriptors.includes(descriptor));
}

/**
 * Of the apps given, in their order, the ones the client's screensaver settings let screenshots
 * of be shown.
 */
export const screenshotsAllowedOf = (client: Client) => (appIds: readonly number[]) => {
  const mode = allowed(client);
  if (mode === "none") return [];
  return appIds.filter((appId) => mode === "all" || !mature(client, appId));
};

// The client gives its own copies by a path under its local address.
export const addressOf = (path: string) =>
  path.startsWith("https://") ? path : `https://steamloopback.host/${path}`;

const shotOf = (shot: ClientShot): Screenshot => ({
  appId: shot.appId,
  address: addressOf(shot.path),
});

/** The reader of the user's screenshots, or none on a client without them. */
export function screenshotsOf(client: Client) {
  const shots = client.screenshots;
  const report = shots.report();
  if (!report.count || !report.range) return undefined;
  // The client's range ends at its last row, not after it.
  const page = async (start: number, total: number, mode: Allowed) => {
    const rows = (await shots.range(start, Math.min(total, start + PAGE) - 1)) ?? [];
    const read = rows.map(shotOf);
    return mode === "all" ? read : read.filter((shot) => !mature(client, shot.appId));
  };
  const countFor = async (mode: Allowed) =>
    mode === "none" ? 0 : (positiveOf(await shots.count()) ?? 0);
  return async (): Promise<Screenshot[]> => {
    const mode = allowed(client);
    const total = await countFor(mode);
    const found: Screenshot[] = [];
    for (let start = 0; start < total && found.length < MOST; start += PAGE)
      found.push(...(await page(start, total, mode)));
    return found.slice(0, MOST);
  };
}
