// The signed-in Steam account, as the id the client holds for it.
import type { AccountPort, Logger } from "@deck-shelves/core";
import type { Client } from "../client/client";
import { textOf } from "../client/values";
import { guarded, memberOf, methodOf } from "./shape";

const STEAM_ID = /^7656119\d{10}$/;
// The client reports this id while nobody is signed in yet. Ids have one length, so comparing
// them as text orders them.
const NOBODY = "76561197960265728";

export function accountPort(client: Pick<Client, "session">, log: Logger): AccountPort {
  const read = () => methodOf(client.session, "GetCurrentUser")?.();
  const user = () =>
    guarded(log, "the signed-in user was not read", read) ??
    memberOf(client.session, "m_CurrentUser");
  return {
    current() {
      const id = textOf(memberOf(user(), "strSteamID"));
      return id !== undefined && STEAM_ID.test(id) && id > NOBODY ? id : undefined;
    },
    // The client sends no notice of a sign-in: it starts its session again, and the plugin with it.
    subscribe: () => () => {},
  };
}
