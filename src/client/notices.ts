// Notices the client sends: a registration with one of its objects, and the listeners a binding
// tells in turn.
import type { Logger } from "@deck-shelves/core";
import { guarded, methodOf } from "../ports/shape";

/**
 * Registers with the client through `owner[name]`; the answer takes the registration off. A
 * client without that call registers nothing.
 */
export function registered(
  log: Logger,
  owner: unknown,
  name: string,
  ...args: unknown[]
): () => void {
  const handle = guarded(log, `the client refused ${name}`, () => methodOf(owner, name)?.(...args));
  return () =>
    void guarded(log, `${name} was not taken off`, () => methodOf(handle, "unregister")?.());
}

/** The listeners of one notice. One that throws is logged and stops nobody else. */
export function listeners<T>(log: Logger) {
  const all = new Set<(notice: T) => void>();
  return {
    add(listener: (notice: T) => void): () => void {
      all.add(listener);
      return () => void all.delete(listener);
    },
    tell(notice: T): void {
      for (const listener of Array.from(all))
        guarded(log, "a listener failed", () => listener(notice));
    },
  };
}

/** Runs `run` at most once per `ms`, keeping the last call of a burst for its end. */
export function throttled(ms: number, run: () => void) {
  let last = Number.NEGATIVE_INFINITY;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    timer = undefined;
    last = Date.now();
    run();
  };
  return {
    call(): void {
      if (timer !== undefined) return;
      const wait = last + ms - Date.now();
      if (wait <= 0) fire();
      else timer = setTimeout(fire, wait);
    },
    stop(): void {
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
