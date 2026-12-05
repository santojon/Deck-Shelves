// The core's requests to the store go through the backend's `request`, which checks the hosts, the
// time-out and the TLS itself; the wishlist through the store's record of the client's session,
// else the backend's own reading; the store country from what the client already holds.
import {
  BackendError,
  type BackendPort,
  type Logger,
  NETWORK_HOSTS,
  NetworkError,
  type NetworkFailure,
  type NetworkPort,
  type NetworkRequest,
  type NetworkResponse,
} from "@deck-shelves/core";
import { held, numberOf, textOf, tried } from "../client/values";
import { appIds, sessionWishlist } from "./session-wishlist";
import { isObject, memberOf, methodOf } from "./shape";

const FAILURES: ReadonlySet<string> = new Set(["offline", "timed-out", "refused", "failed"]);
const COUNTRY = /^[A-Za-z]{2}$/;
const COOKIE_COUNTRY = /(?:^|;\s*)steamCountry=([A-Za-z]{2})(?![A-Za-z])/;

/** Whether the binding may ask for an address: HTTPS to one of the core's hosts, on its port. */
export function allowed(address: string): boolean {
  const url = tried(() => new URL(address));
  return (
    url?.protocol === "https:" && NETWORK_HOSTS.includes(url.hostname) && url.port === ""
  );
}

const failureOf = (value: unknown): NetworkFailure => {
  const text = textOf(value);
  return text !== undefined && FAILURES.has(text) ? (text as NetworkFailure) : "failed";
};

// A call that never reached the network: the backend's own time-out is the request's.
function fromBackend(error: unknown): never {
  const reason = error instanceof BackendError && error.reason === "timed-out" ? "timed-out" : "failed";
  throw new NetworkError(reason, error instanceof Error ? error.message : String(error));
}

const isText = (entry: [string, unknown]): entry is [string, string] => typeof entry[1] === "string";

function headersOf(value: unknown): Record<string, string> {
  return Object.fromEntries((isObject(value) ? Object.entries(value) : []).filter(isText));
}

/** The backend's answer as a response, or the failure it says, as a rejection. */
export function responseOf(answer: unknown): NetworkResponse {
  const failure = memberOf(answer, "failure");
  if (failure !== undefined)
    throw new NetworkError(failureOf(failure), textOf(memberOf(answer, "message")));
  const status = numberOf(memberOf(answer, "status"));
  const body = memberOf(answer, "body");
  if (status === undefined || typeof body !== "string")
    throw new NetworkError("failed", "the backend's answer has no status");
  return { status, headers: headersOf(memberOf(answer, "headers")), body };
}

// The backend sends a GET with nothing of the caller's but the address, within the time-out. The
// Backend port's own ceiling is above the longest time-out the backend takes, so a slow answer
// still comes back as the request's.
const argsOf = (request: NetworkRequest) =>
  held({ address: request.address, timeout_ms: request.timeoutMs });

/** The ids the backend's wishlist answered, in its order; anything else rejects as a request. */
export function wishlistOf(answer: unknown): number[] {
  if (memberOf(answer, "ok") !== true)
    throw new NetworkError(
      failureOf(memberOf(answer, "failure")),
      textOf(memberOf(answer, "error")) ?? "the wishlist was not read",
    );
  const ids = appIds(memberOf(answer, "ids"));
  if (ids.length === 0) throw new NetworkError("failed", "the wishlist answered no games");
  return ids;
}

const twoLetters = (value: unknown): string | undefined => {
  const text = textOf(value);
  return text !== undefined && COUNTRY.test(text) ? text.toLowerCase() : undefined;
};

/** The store country: the session's cookie, then the signed-in user, then the client's own. */
export function countryOf(scope: unknown, session: unknown): string | undefined {
  const cookie = textOf(tried(() => memberOf(memberOf(scope, "document"), "cookie")));
  const user = tried(() => methodOf(session, "GetCurrentUser")?.());
  return (
    twoLetters(cookie?.match(COOKIE_COUNTRY)?.[1]) ??
    twoLetters(memberOf(user, "strCountryCode")) ??
    twoLetters(memberOf(user, "strCountry")) ??
    twoLetters(memberOf(scope, "g_strCountryCode"))
  );
}

export interface NetworkReach {
  readonly call: BackendPort["call"];
  /** The signed-in account's SteamID64, for the wishlist. */
  readonly account: () => string | undefined;
  /** The client's global object: its fetch carries the session's cookies, its document the country's. */
  readonly scope: unknown;
  /** The client's own state, which holds the signed-in user. */
  readonly session: () => unknown;
  readonly log?: Logger;
}

// The backend's reading, given the signed-in account's id: the store API's public answer, then the
// session's token for a private list.
async function backendWishlist(reach: NetworkReach): Promise<number[]> {
  const steamid = reach.account();
  const answer = await reach.call("get_wishlist", steamid ? { steamid } : {}).catch(fromBackend);
  return wishlistOf(answer);
}

export function networkPort(reach: NetworkReach): NetworkPort {
  return {
    async request(request) {
      if (!allowed(request.address)) throw new NetworkError("refused", "address not allowed");
      return responseOf(await reach.call("request", argsOf(request)).catch(fromBackend));
    },
    async wishlist() {
      const own = await sessionWishlist(reach.scope);
      if ("ids" in own) return own.ids;
      reach.log?.info("the wishlist is read by the backend", { reason: own.reason });
      return backendWishlist(reach);
    },
    country: async () => countryOf(reach.scope, reach.session()),
  };
}
