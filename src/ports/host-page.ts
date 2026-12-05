// The loader has no page of its own for a plugin, its logs or its updates. Addresses open in the
// system's browser, through the client, and an update opens the releases' address.
import type { HostPagePort, Logger } from "@deck-shelves/core";
import { guarded, memberOf, methodOf } from "./shape";

/** The port, or none when the client cannot open an address. */
export function hostPagePort(
  client: unknown,
  releases: string,
  log: Logger,
): HostPagePort | undefined {
  const browse = methodOf(memberOf(client, "System"), "OpenInSystemBrowser");
  if (!browse) return undefined;
  const openAddress = (address: string) =>
    void guarded(log, "the address was not opened", () => browse(address));
  return {
    open(page) {
      if (page === "updates") openAddress(releases);
    },
    openAddress,
    pages: ["updates"],
  };
}
