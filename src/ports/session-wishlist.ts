// The wishlist read in the renderer, from the store's record of the signed-in user, asked with the
// cookies the client already holds: the session never passes through the plugin's code, and nothing
// of the account goes in the address. No redirect is followed and the answer is capped.
import { itemsOf, numberOf } from "../client/values";
import { memberOf, methodOf } from "./shape";

export const USER_DATA = "https://store.steampowered.com/dynamicstore/userdata/";
const WAIT_MS = 10_000;
export const MAX_BYTES = 4 * 1024 * 1024;

export type SessionWishlist = { readonly ids: number[] } | { readonly reason: string };

interface Gathered {
  text: string;
  size: number;
  readonly decoder: TextDecoder;
}

// One chunk more of the answer: "more", "done" at its end, "over" past the cap or in another shape.
async function more(read: () => unknown, into: Gathered): Promise<"more" | "done" | "over"> {
  const part = await read();
  if (memberOf(part, "done") === true) return "done";
  const value = memberOf(part, "value");
  if (!(value instanceof Uint8Array)) return "over";
  into.size += value.byteLength;
  into.text += into.decoder.decode(value, { stream: true });
  return into.size > MAX_BYTES ? "over" : "more";
}

/** The text of an answer's body, or none when it runs past the cap. */
export async function cappedText(body: unknown): Promise<string | undefined> {
  const reader = methodOf(body, "getReader")?.();
  const read = methodOf(reader, "read");
  if (!read) return undefined;
  const into: Gathered = { text: "", size: 0, decoder: new TextDecoder() };
  let step = await more(read, into);
  while (step === "more") step = await more(read, into);
  if (step === "done") return into.text + into.decoder.decode();
  void Promise.resolve(methodOf(reader, "cancel")?.()).catch(() => undefined);
  return undefined;
}

/** The app ids in a list, in its order; anything that is not one is left out. */
export const appIds = (value: unknown): number[] =>
  itemsOf(value)
    .map(numberOf)
    .filter((id): id is number => id !== undefined && Number.isInteger(id) && id > 0);

function wishlistIn(text: string | undefined): SessionWishlist {
  if (text === undefined) return { reason: "an answer too large or without a body" };
  let record: unknown;
  try {
    record = JSON.parse(text);
  } catch {
    return { reason: "an answer that is not the store's record" };
  }
  const ids = appIds(memberOf(record, "rgWishlist"));
  return ids.length > 0 ? { ids } : { reason: "no games in the session's record" };
}

async function answered(response: unknown): Promise<SessionWishlist> {
  if (memberOf(response, "ok") !== true)
    return { reason: `status ${String(memberOf(response, "status"))}` };
  return wishlistIn(await cappedText(memberOf(response, "body")));
}

/** The wishlist the store keeps for the session of the client's renderer, through `scope`'s fetch;
 *  a reason instead when that gives none. */
export async function sessionWishlist(scope: unknown): Promise<SessionWishlist> {
  const send = methodOf(scope, "fetch");
  if (!send) return { reason: "no fetch" };
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), WAIT_MS);
  try {
    const init = { credentials: "include", redirect: "error", cache: "no-store", signal: abort.signal };
    return await answered(await send(USER_DATA, init));
  } catch {
    return { reason: abort.signal.aborted ? "no answer in time" : "no answer" };
  } finally {
    clearTimeout(timer);
  }
}
