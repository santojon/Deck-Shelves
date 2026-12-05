// Toasts, the plugin's own first and the loader's toaster for the rest, and the log on the
// renderer's console under the plugin's name.
import type { LogFields, Logger, NotificationsPort, Toast } from "@deck-shelves/core";
import { createElement } from "react";
import { DeckShelvesLogo } from "../components/icons";
import type { Lent } from "./loader";
import { guarded } from "./shape";
import { ownToasts, type ToastPlaces } from "./toasts";

const NAME = "Deck Shelves";

const line = (message: string, fields?: LogFields): unknown[] =>
  fields ? [NAME, message, fields] : [NAME, message];

/** The edition's logger; the debug level only when `debug` is on. */
export const consoleLog = (debug: boolean): Logger => ({
  debug(message, fields) {
    if (debug) console.debug(...line(message, fields));
  },
  info: (message, fields) => console.info(...line(message, fields)),
  warn: (message, fields) => console.warn(...line(message, fields)),
  error: (message, fields) => console.error(...line(message, fields)),
});

// The plugin's logo beside every toast, and the kind's icon beside its title.
const shownAs = (toast: Toast) => ({
  title: toast.title,
  body: toast.body,
  duration: toast.durationMs,
  logo: createElement(DeckShelvesLogo),
  icon: toast.icon,
  onClick: toast.onActivate,
});

export interface ToastSources extends ToastPlaces {
  /** Whether a game runs now: the controller window is hidden then. */
  readonly gameRunning: () => boolean;
  readonly lent: Pick<Lent, "toast">;
}

/** The port, and what takes a toast on screen away. The loader's toaster shows what the plugin's
 *  own cannot: a toast with an action, one while a game runs, one with no page to draw on. */
export function notificationsPort(from: ToastSources, log: Logger) {
  const own = ownToasts(from);
  const ours = (toast: Toast) =>
    !toast.onActivate &&
    !from.gameRunning() &&
    own.show(
      { title: toast.title, body: toast.body, icon: createElement(DeckShelvesLogo) },
      toast.durationMs,
    );
  const show = (toast: Toast) => {
    if (!ours(toast)) from.lent.toast(shownAs(toast));
  };
  const port: NotificationsPort = {
    toast: (toast) => void guarded(log, "the toast was not shown", () => show(toast)),
    log,
  };
  return { port, stop: own.stop };
}
