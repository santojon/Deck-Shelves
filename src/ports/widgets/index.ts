// What the core's own widgets show of the place, from the client and the plugin's backend. This
// edition reads no saves.
import type { Logger, WidgetReadingsPort } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import type { Call } from "../device/system";
import { achievementsReading, playersOf, screenshotsReading } from "./games";
import { batteryReading, downloadsReading, friendsReading } from "./place";
import { storageOf } from "./storage";

export interface WidgetSources {
  readonly client: Client;
  readonly call: Call;
}

export function widgetReadingsPort({ client, call }: WidgetSources, log: Logger): WidgetReadingsPort {
  return {
    battery: batteryReading(client),
    downloads: downloadsReading(client),
    friends: friendsReading(client),
    achievements: achievementsReading(client),
    screenshots: screenshotsReading(client),
    storage: storageOf(client, call, log),
    players: playersOf(call),
    hourFormat: () => client.locale.timeFormat(),
  };
}
