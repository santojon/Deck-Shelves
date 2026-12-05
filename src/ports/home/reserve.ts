// The two calls of the client's React DOM that draw the Home's area: the one that carries a tree
// into another element, for the component the loader draws, and the one that makes a root, which
// can also sit in a module the loader's library finds by name.
import { tried } from "../../client/values";
import { memberOf, methodOf } from "../shape";

const DOMS = ["SP_REACTDOM", "ReactDOM"];

// React DOM carries a call itself, or on its default.
function callOf(scope: unknown, name: string) {
  const doms = DOMS.map((dom) => memberOf(scope, dom));
  const holders = doms.flatMap((dom) => [dom, memberOf(dom, "default")]);
  return holders.map((holder) => methodOf(holder, name)).find((call) => call);
}

function found(library: unknown) {
  const isIt = (_: unknown, name: unknown) => name === "createRoot";
  const module = tried(() => methodOf(library, "findModuleByExport")?.(isIt));
  return methodOf(module, "createRoot");
}

/** The call that carries a tree into `into`, or undefined on a client without it. */
export const portalIn = (scope: unknown) => callOf(scope, "createPortal");

/** A root in `host`, or undefined on a client that gives no way to make one. */
export const ownRootIn = (scope: unknown, library: unknown, host: Element): unknown =>
  (callOf(scope, "createRoot") ?? found(library))?.(host);
