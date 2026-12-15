// The names the client in use gives its classes: the class reader of `@open-gaming-tools/steam`
// gives the card's and the row's, and the loader's library the ones the reader has not found. The
// plugin keeps none of them.
import { type ClassGroupName, type ClientClasses, createClientClasses } from "@open-gaming-tools/steam";
import { textOf, tried } from "../../client/values";
import { memberOf, methodOf } from "../shape";

export const named = (table: unknown, name: string): string | undefined =>
  textOf(memberOf(table, name));

/** The library's table that names every one of the members, or none. */
export function classTable(library: unknown, ...members: string[]): unknown {
  const has = (table: unknown) => members.every((member) => named(table, member) !== undefined);
  return tried(() => methodOf(library, "findClassModule")?.(has));
}

// One reader per page: a group it found stays found for as long as the page lives.
const readers = new WeakMap<Document, ClientClasses>();

function readerOf(page: Document): ClientClasses {
  const kept = readers.get(page) ?? createClientClasses({ document: page });
  readers.set(page, kept);
  return kept;
}

/** A class of a client's group by its key, as the page's sheets hold it, or as the library's table
 *  that names `members` has it. */
export function clientClass(
  page: Document | undefined,
  library: unknown,
  [group, key]: readonly [ClassGroupName, string],
  members: readonly string[],
): string | undefined {
  const read = page ? tried(() => readerOf(page).className(group, key)) : undefined;
  return read ?? named(classTable(library, ...members), key);
}
