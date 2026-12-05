// An app's short and full description, as the client's details hold them. The client fetches them
// on request, so the first answers may be empty: the core asks again while it waits.
import type { AppDescriptions } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { held, textOf, tried } from "../../client/values";
import { memberOf, methodOf } from "../shape";

// A request the client could not answer, offline for one, is made again after this long.
const AGAIN_MS = 60_000;

/** The reader over the client's details, which requests an app's descriptions while it has none. */
export function descriptionsOf(client: Pick<Client, "appDetails">) {
  const requested = new Map<number, number>();
  const request = (appId: number) => {
    const last = requested.get(appId) ?? Number.NEGATIVE_INFINITY;
    if (Date.now() - last < AGAIN_MS) return;
    requested.set(appId, Date.now());
    tried(() => methodOf(client.appDetails, "RequestDescriptionsData")?.(appId));
  };
  return async (appId: number): Promise<AppDescriptions> => {
    const known = tried(() => methodOf(client.appDetails, "GetDescriptions")?.(appId));
    const short = textOf(memberOf(known, "strSnippet"));
    if (short === undefined) request(appId);
    return held({ short, full: textOf(memberOf(known, "strFullDescription")) });
  };
}
