// The signed-in Steam account, as the id the client holds for it.
import type { AccountPort } from "@deck-shelves/core";
import type { Client } from "../client/client";

const STEAM_ID = /^7656119\d{10}$/;
// The client reports this id while nobody is signed in yet. Ids have one length, so comparing
// them as text orders them.
const NOBODY = "76561197960265728";

/** Tells when the client has another account signed in than before, and compares it when asked. */
export function onOtherAccount(
  account: Pick<Client["account"], "user" | "subscribe">,
  listener: () => void,
) {
  let last = account.user()?.steamId;
  const compare = () => {
    const now = account.user()?.steamId;
    if (now === undefined || now === last) return;
    last = now;
    listener();
  };
  // The client's notice is of the accounts it keeps: it comes for a change in any of them, and may
  // come before the id changes.
  return { compare, stop: account.subscribe(compare) };
}

export function accountPort(client: Pick<Client, "account">): AccountPort {
  return {
    current() {
      const id = client.account.user()?.steamId;
      return id !== undefined && STEAM_ID.test(id) && id > NOBODY ? id : undefined;
    },
    // The client sends no notice of a sign-in: it starts its session again, and the plugin with it.
    subscribe: () => () => {},
  };
}
