// Toasts on the loader's toaster, and the log on the renderer's console under the plugin's name.
import type { LogFields, Logger, NotificationsPort, Toast } from "@deck-shelves/core";
import { createElement } from "react";
import { DeckShelvesLogo } from "../components/icons";
import type { Lent } from "./loader";
import { guarded } from "./shape";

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

export interface ToastSources {
  readonly lent: Pick<Lent, "toast">;
}

/** The port: every toast on the loader's toaster, the one the client's own notifications use. */
export function notificationsPort(from: ToastSources, log: Logger): NotificationsPort {
  return {
    toast: (toast) =>
      void guarded(log, "the toast was not shown", () => from.lent.toast(shownAs(toast))),
    log,
  };
}
