// The Home's area and the tab sections draw in a root of their own from the client's React DOM
// bound at the start, else through a portal from a tree already on screen. Only a section in the
// client's own tab is first given a root from the `createRoot` the loader's library finds.
import { createHostRoot, createPortal } from "@shelveslabs/ui/host-react";
import { tried } from "../../client/values";
import { methodOf } from "../shape";

/** The call that carries a tree into `into`. */
export const portalIn = () => (tree: unknown, into: Element) => createPortal(tree, into);

/** A root in `host`, or undefined where the bound React DOM makes none. */
export const ownRootIn = (host: Element): unknown => tried(() => createHostRoot(host));

function found(library: unknown) {
  const isIt = (_: unknown, name: unknown) => name === "createRoot";
  const module = tried(() => methodOf(library, "findModuleByExport")?.(isIt));
  return methodOf(module, "createRoot");
}

/** Makes the roots of the sections in the client's own tabs; undefined where neither the bound
 *  React DOM nor the loader makes one. The loader's library is read when the first section needs
 *  it, and what it gave serves the next ones. */
export function sectionRootIn(library: unknown) {
  let lent: ReturnType<typeof found>;
  return (host: Element): unknown => {
    const own = ownRootIn(host);
    if (own) return own;
    lent ??= found(library);
    return tried(() => lent?.(host));
  };
}
