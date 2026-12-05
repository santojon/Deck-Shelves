// The names the client's classes have on the running client, as the loader's library reads them
// from the client's own tables. The plugin keeps none of them.
import { textOf, tried } from "../../client/values";
import { memberOf, methodOf } from "../shape";

export const named = (table: unknown, name: string): string | undefined =>
  textOf(memberOf(table, name));

/** The library's table that names every one of the members, or none. */
export function classTable(library: unknown, ...members: string[]): unknown {
  const has = (table: unknown) => members.every((member) => named(table, member) !== undefined);
  return tried(() => methodOf(library, "findClassModule")?.(has));
}
