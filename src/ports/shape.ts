// Reads of values whose shape is not known: what the loader and the client hand over.
import type { Logger } from "@deck-shelves/core";

type Shape = Readonly<Record<string, unknown>>;

export const isObject = (value: unknown): value is Shape =>
  (typeof value === "object" && value !== null) || typeof value === "function";

/** A member of a value, or undefined when the value holds none. */
export const memberOf = (value: unknown, name: string): unknown =>
  isObject(value) ? value[name] : undefined;

/** An element of any window: `instanceof` fails for one drawn in another window. */
export const isElement = (value: unknown): value is Element =>
  isObject(value) && memberOf(value, "nodeType") === 1;

/** A member that is a function, called on its owner. */
export function methodOf(
  value: unknown,
  name: string,
): ((...args: unknown[]) => unknown) | undefined {
  const method = memberOf(value, name);
  return typeof method === "function" ? (...args) => method.apply(value, args) : undefined;
}

/** Runs a call into the loader or the client; a throw is logged and answers undefined. */
export function guarded<T>(log: Logger, what: string, run: () => T): T | undefined {
  try {
    return run();
  } catch (error) {
    log.warn(what, { error: String(error) });
    return undefined;
  }
}
