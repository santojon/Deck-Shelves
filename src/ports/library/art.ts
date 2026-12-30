// Where an app's art loads from, in the order the client's library tries it: the user's own image
// where the client found one, the client's copies, then the store's; a shortcut has none of the
// store's.
import type { AppArt } from "@deck-shelves/core";
import { APP_ART_ORIGINS } from "@open-gaming-tools/steam";
import { type ArtPorts, type ArtStore, openArt, systemArtPorts } from "@shelveslabs/data/art";
import type { Client } from "../../client/client";

/** The art of an app, whether the client lists it or only the store has it. */
export const artOf = (client: Pick<Client, "art">, appId: number): AppArt => client.art.art(appId);

/** The device's copies of the store's art, which the core holds for the first cards and lets go:
 *  the store's images alone, never the client's copies or the user's own images. */
export const storeImages = (ports: ArtPorts | undefined = systemArtPorts()): ArtStore =>
  openArt({ origins: APP_ART_ORIGINS.store, ports });
