// The other copies of the plugin running in this client: the copies of this line publish in the
// core's registry, and a copy of the 3.4 line only leaves its entry in the record of copies, which
// is read and never written. Its arrival or its leaving is told at the next read that finds it.
import type { CoexistencePort, CopyState, Logger } from "@deck-shelves/core";
import { sharedCoexistence } from "@deck-shelves/core/integrations";
import { listeners } from "../client/notices";
import type { InstanceRecord } from "./instances";

// A 3.4 copy says no version, so the count tells one arriving.
const signature = (copies: readonly CopyState[]) =>
  `${copies.length} ${copies.map((copy) => copy.version).join(" ")}`;

/** `scope` is the client's global object. */
export function coexistencePort(scope: object, record: InstanceRecord, log: Logger): CoexistencePort {
  const registry = sharedCoexistence(scope);
  const heard = listeners<void>(log);
  let known = signature(record.earlier());

  // Told after the read that found the change, never inside it.
  function earlier(): CopyState[] {
    const found = record.earlier();
    const now = signature(found);
    if (now !== known) {
      known = now;
      log.info("a copy of the plugin's earlier line came or left", { copies: found.length });
      queueMicrotask(() => heard.tell());
    }
    return found;
  }

  return {
    publish: (state) => registry.publish(state),
    others: () => [...registry.others(), ...earlier()],
    subscribe(listener) {
      const stops = [registry.subscribe(listener), heard.add(listener)];
      return () => {
        for (const stop of stops) stop();
      };
    },
  };
}
