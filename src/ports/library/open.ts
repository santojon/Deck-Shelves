// The client's own pages for an app, for a shelf's source and for the store.
import type { LibraryPort, Logger } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { textOf } from "../../client/values";
import type { PageMoves } from "../navigation";
import { guarded, memberOf, methodOf } from "../shape";

// A collection has a page of its own; any other source opens the library where the user left it.
function pathOf(source: unknown): string {
  const collection =
    memberOf(source, "type") === "collection"
      ? textOf(memberOf(source, "collectionId"))
      : undefined;
  return collection === undefined ? "/library" : `/library/collection/${collection}`;
}

/** The openers of the library's own pages. */
export function openers(
  navigation: Pick<PageMoves, "open">,
  log: Logger,
): Pick<LibraryPort, "openApp" | "openSource"> {
  return {
    openApp: (appId) =>
      void guarded(log, "the app's page was not opened", () =>
        navigation.open(`/library/app/${appId}`),
      ),
    openSource: (source) =>
      void guarded(log, "the library was not opened", () => navigation.open(pathOf(source))),
  };
}

const STORE = "https://store.steampowered.com";

/**
 * The opener of the store's pages, through the client's own store view or, without it, a browser:
 * the system's, else the client's own; none on a client with none of the three.
 */
export function storeOpener(client: Client, log: Logger): Pick<LibraryPort, "openStore"> {
  const { steam } = client;
  const inClient = methodOf(memberOf(steam, "URL"), "ExecuteSteamURL");
  const inBrowser =
    methodOf(memberOf(steam, "System"), "OpenInSystemBrowser") ??
    methodOf(memberOf(steam, "WebChat"), "OpenURLInClient");
  if (!inClient && !inBrowser) return {};
  // The client knows the address of the signed-in user's own wishlist.
  const wishlist = () =>
    textOf(memberOf(memberOf(memberOf(client.addresses, "m_steamUrls"), "userwishlist"), "url")) ??
    `${STORE}/wishlist/`;
  const open = (address: string, link = `steam://openurl/${address}`) =>
    void guarded(log, "the store was not opened", () =>
      inClient ? inClient(link) : inBrowser?.(address),
    );
  return {
    openStore(at) {
      if (at === "wishlist") open(wishlist());
      else if (at === "specials") open(`${STORE}/specials/`);
      else open(`${STORE}/app/${at}/`, `steam://store/${at}`);
    },
  };
}
