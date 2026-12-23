import { bindHostReact, bindHostReactDom, type ShReactDom } from "@shelveslabs/ui/host-react";
import * as React from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";

/** The calls a client's React DOM gives; the test's own React DOM's when left out. */
export type ClientDom = Partial<ShReactDom> | null;

export const BOTH: ClientDom = { createRoot, createPortal };

/** Binds the test's React and `dom`, as the plugin's start binds the client's. */
export function bindDom(dom: ClientDom = BOTH): void {
  bindHostReact(React);
  bindHostReactDom(dom as ShReactDom | null);
}
