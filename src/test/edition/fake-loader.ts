// A stand-in for the loader, its UI library and the plugin's backend, recording what it is handed.
import { version as CORE_VERSION } from "@deck-shelves/core/package.json";
import { createElement, type ReactNode } from "react";
import { CORE_VERSION_METHOD } from "../../ports/backend";
import type { Loader } from "../../ports/loader";

type Args = Readonly<Record<string, unknown>>;
type Answer = (method: string, args: Args) => unknown;

/** A focus target as the client's: a plain element that calls `onActivate` on a click. */
export function Focusable(props: {
  children?: ReactNode;
  onActivate?: () => void;
  className?: string;
  role?: string;
}) {
  return createElement(
    "div",
    {
      className: props.className,
      role: props.role,
      onClick: props.onActivate,
      "data-fake": "focus",
    },
    props.children,
  );
}

interface Given {
  library?: Record<string, unknown>;
  answer?: Answer;
  /** The settings the backend holds when the plugin starts. */
  settings?: unknown;
  /** More of the backend's methods, beside the settings ones. */
  methods?: Record<string, (args: Args) => unknown>;
  /** The core the backend says it runs; the bundle's unless a test says otherwise. */
  coreVersion?: unknown;
}

export function fakeLoader(options: Given = {}) {
  const calls: { method: string; args?: Args }[] = [];
  const toasts: unknown[] = [];
  const routes = new Map<string, unknown>();
  /** The components the loader was handed to draw in the client's own tree, by name. */
  const components = new Map<string, () => ReactNode>();
  const navigation: string[] = [];
  let written: unknown = options.settings;
  const methods: Record<string, (args: Args) => unknown> = {
    get_settings: () => written ?? { enabled: false },
    set_settings(args) {
      written = args.settings;
      return true;
    },
    keep_account_salt: (args) => ({ salt: args.salt }),
    list_backups: () => ({ backups: [], quarantined: 0 }),
    ...options.methods,
  };
  const settings: Answer = (method, args) => methods[method]?.(args);
  const coreSaid = () => ("coreVersion" in options ? options.coreVersion : CORE_VERSION);
  const loader: Loader = {
    routerHook: {
      addRoute: (path: string, page: unknown) => routes.set(path, page),
      removeRoute: (path: string) => routes.delete(path),
      addGlobalComponent: (name: string, component: () => ReactNode) =>
        components.set(name, component),
      removeGlobalComponent: (name: string) => components.delete(name),
    },
    // The backend of the same build names its core, and that exchange is left out of `calls`.
    async call(method, args) {
      if (method === CORE_VERSION_METHOD) return coreSaid();
      calls.push({ method, args });
      return (options.answer ?? settings)(method, args ?? {});
    },
    lent: {
      library: {
        Navigation: {
          Navigate: (path: string) => navigation.push(`open ${path}`),
          NavigateBack: () => navigation.push("back"),
          CloseSideMenus: () => navigation.push("close menus"),
        },
        ...options.library,
      },
      toast: (toast: unknown) => toasts.push(toast) > 0,
      // A picker the user always cancels.
      pick: async () => undefined,
    },
  };
  return { loader, calls, toasts, routes, components, navigation, written: () => written };
}

export const quietLog = { debug() {}, info() {}, warn() {}, error() {} };
