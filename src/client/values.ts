// Values read off the client's objects, each undefined when the client holds something else there.
import { isObject, methodOf } from "../ports/shape";

export const textOf = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

export const numberOf = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** A number above zero: the client writes 0 where it has none. */
export function positiveOf(value: unknown): number | undefined {
  const number = numberOf(value);
  return number !== undefined && number > 0 ? number : undefined;
}

/** A time the client keeps in seconds, in milliseconds. */
export function timeOf(seconds: unknown): number | undefined {
  const at = positiveOf(seconds);
  return at === undefined ? undefined : at * 1000;
}

const isIterable = (value: unknown): value is Iterable<unknown> =>
  isObject(value) && typeof Reflect.get(value, Symbol.iterator) === "function";

/** The members of a list the client keeps as an array, a set or a map. */
export function itemsOf(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const members = methodOf(value, "values")?.();
  return isIterable(members) ? Array.from(members) : [];
}

/** A read the client may refuse while it is still starting; a throw answers undefined. */
export function tried<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/** The members that hold a value, as an object without the others. */
export function held<T extends object>(fields: T): T {
  const kept = Object.entries(fields).filter(([, value]) => value !== undefined);
  return Object.fromEntries(kept) as T;
}

/** What the client answered; the core asks again after a read that rejects. */
export function answered<T>(read: T | undefined, what: string): T {
  if (read === undefined) throw new Error(`the ${what} were not read`);
  return read;
}
