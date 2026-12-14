// The Home's area and the tab sections draw through the client's React DOM bound at the start: a
// root of their own where that React DOM makes roots, else a portal from a tree already on screen.
import { createHostRoot, createPortal } from "@shelveslabs/ui/host-react";
import { tried } from "../../client/values";

/** The call that carries a tree into `into`. */
export const portalIn = () => (tree: unknown, into: Element) => createPortal(tree, into);

/** A root in `host`, or undefined where the bound React DOM has no `createRoot`. */
export const ownRootIn = (host: Element): unknown => tried(() => createHostRoot(host));
