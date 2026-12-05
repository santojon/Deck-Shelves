// One activation of the plugin, and whether it is the first since the client started.
import type { LifecyclePort } from "@deck-shelves/core/integrations";
import { memberOf } from "./shape";

// The client's global object outlives a reload of the plugin, and only a client restart replaces
// it. The mark is this line's own: the 3.4 line keeps another, for its own count.
const SESSION_MARK = "__DECK_SHELVES_SESSION_STARTED__";

/** `scope` is the client's global object. */
export function lifecyclePort(scope: object): LifecyclePort {
  const newSession = memberOf(scope, SESSION_MARK) !== true;
  if (newSession) Reflect.set(scope, SESSION_MARK, true);
  return { activationId: crypto.randomUUID(), newSession };
}
