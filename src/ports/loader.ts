// What the bindings take from the loader, read through the seam. None of it is trusted to have a
// shape: each binding checks what it uses.
import { call, lentLibrary, lentPick, lentToast, routerHookOf } from "../runtime/host/decky";

/** What the loader lends besides its entry, the backend and the routes. The bindings take each
 *  member last, where the steam package, the UI library and the edition's own code have none. */
export interface Lent {
  /** The loader's UI library, as its global holds it. */
  readonly library: unknown;
  /** Shows a toast through the loader's toaster: what the toaster answers. Throws where it has none. */
  readonly toast: (toast: unknown) => unknown;
  /** The loader's file picker, with the arguments it takes. */
  readonly pick?: (...args: unknown[]) => Promise<unknown>;
}

export interface Loader {
  readonly routerHook: unknown;
  /** Calls a backend method with one object of named arguments, or with none. */
  readonly call: (method: string, args?: Readonly<Record<string, unknown>>) => Promise<unknown>;
  readonly lent: Lent;
}

/** The loader as the entry finds it; `api` is what the entry was called with. */
export function loaderOf(api: unknown): Loader {
  return {
    routerHook: routerHookOf(api),
    call: (method, args) => (args === undefined ? call(method) : call(method, args)),
    lent: { library: lentLibrary(), toast: lentToast, pick: lentPick },
  };
}
