// The loader's own modal: its helper shows an element over the client, and its answer closes it.
import type { ComponentType } from "react";
import { isObject, memberOf, methodOf } from "../ports/shape";

export const isComponent = <P>(value: unknown): value is ComponentType<P> => isObject(value);

// What closes a dialog the loader's modal helper shows, in the forms its answer has had.
const CLOSERS: readonly ((handle: unknown) => (() => unknown) | undefined)[] = [
  (handle) => (typeof handle === "function" ? () => handle() : undefined),
  (handle) => methodOf(handle, "Close"),
  (handle) => methodOf(handle, "closeModal"),
  (handle) => methodOf(memberOf(handle, "props"), "closeModal"),
];

export const closerOf = (handle: unknown) =>
  CLOSERS.map((read) => read(handle)).find((close) => close !== undefined);
