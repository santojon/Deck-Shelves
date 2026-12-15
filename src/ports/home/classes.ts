// The names the client in use gives its classes, as the class reader of `@open-gaming-tools/steam`
// gives the card's and the row's. The plugin keeps none of them.
import { type ClassGroupName, type ClientClasses, createClientClasses } from "@open-gaming-tools/steam";
import { textOf, tried } from "../../client/values";
import { memberOf } from "../shape";

export const named = (table: unknown, name: string): string | undefined =>
  textOf(memberOf(table, name));

// One reader per page: a group it found stays found for as long as the page lives.
const readers = new WeakMap<Document, ClientClasses>();

function readerOf(page: Document): ClientClasses {
  const kept = readers.get(page) ?? createClientClasses({ document: page });
  readers.set(page, kept);
  return kept;
}

/** A class of a client's group by its key, as the page's sheets hold it. */
export function clientClass(
  page: Document | undefined,
  [group, key]: readonly [ClassGroupName, string],
): string | undefined {
  return page ? tried(() => readerOf(page).className(group, key)) : undefined;
}
