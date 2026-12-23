// The Home's area and the tab sections draw through the client's React DOM bound at the start: a
// root of their own where that React DOM makes roots, else a root from the client's `createRoot`
// that the loader's library gives, else a portal from a tree already on screen.
import { createHostRoot, createPortal } from "@shelveslabs/ui/host-react";
import { tried } from "../../client/values";
import { methodOf } from "../shape";

/** The call that carries a tree into `into`. */
export const portalIn = () => (tree: unknown, into: Element) => createPortal(tree, into);

function found(library: unknown) {
  const isIt = (_: unknown, name: unknown) => name === "createRoot";
  const module = tried(() => methodOf(library, "findModuleByExport")?.(isIt));
  return methodOf(module, "createRoot");
}

/** A root in `host`, or undefined where neither the bound React DOM nor the loader makes one. */
export const ownRootIn =
  (library: unknown) =>
  (host: Element): unknown =>
    tried(() => createHostRoot(host)) ?? tried(() => found(library)?.(host));
