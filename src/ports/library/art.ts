// Where an app's art loads from, in the order the client's library tries it: the user's own image
// where the client found one, the client's copies, then the store's; a shortcut has none of the
// store's.
import type { AppArt } from "@deck-shelves/core";
import { type ArtPorts, type ArtStore, openArt, systemArtPorts } from "@shelveslabs/data/art";
import type { Client } from "../../client/client";

/** The origins of the store's images, of which the device keeps copies; never the client's copies
 *  or the user's own images. */
export const STORE_IMAGE_ORIGINS = ["https://shared.steamstatic.com", "https://cdn.akamai.steamstatic.com"];

/** The art of an app, whether the client lists it or only the store has it. */
export const artOf = (client: Pick<Client, "art">, appId: number): AppArt => client.art.art(appId);

/** The device's copies of the store's art, which the core holds for the first cards and lets go. */
export const storeImages = (ports: ArtPorts | undefined = systemArtPorts()): ArtStore =>
  openArt({ origins: STORE_IMAGE_ORIGINS, ports });
