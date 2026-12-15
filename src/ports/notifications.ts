// Toasts on the loader's toaster, and the log on the renderer's console under the plugin's name.
// Every toast there also leaves an entry in the client's list of notifications.
import type { LogFields, Logger, NotificationsPort, Toast } from "@deck-shelves/core";
import { createElement } from "react";
import { DeckShelvesLogo } from "../components/icons";
import type { Lent } from "./loader";
import { memberOf, methodOf } from "./shape";
import { numberOf, tried } from "../client/values";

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

// The toast's own picture beside it, else the plugin's logo, and the kind's icon beside its title.
const shownAs = (toast: Toast) => ({
  title: toast.title,
  body: toast.body,
  duration: toast.durationMs,
  logo: toast.picture ?? createElement(DeckShelvesLogo),
  icon: toast.icon,
  onClick: toast.onActivate,
});

// A toast the core lists in the client's own tab takes its entry out of the client's list once
// it has shown, and once more a little later: the entry can reach the list after the toast.
const OUT_AFTER_MS = [1000, 6000];
const SHOWN_MS = 5000;

function leaveTheList(answer: unknown, toast: Toast): void {
  const dismiss = methodOf(answer, "dismiss");
  if (!dismiss) return;
  const shown = numberOf(memberOf(memberOf(answer, "data"), "duration")) ?? toast.durationMs ?? SHOWN_MS;
  for (const after of OUT_AFTER_MS) setTimeout(() => tried(() => dismiss()), shown + after);
}

export interface ToastSources {
  readonly lent: Pick<Lent, "toast">;
}

function show(from: ToastSources, toast: Toast, log: Logger): void {
  let answer: unknown;
  try {
    answer = from.lent.toast(shownAs(toast));
  } catch (error) {
    log.warn("the toast was not shown", { error: String(error) });
    return;
  }
  if (toast.listedInClientTab) leaveTheList(answer, toast);
  log.debug("a toast was shown", { ms: toast.durationMs, listed: toast.listedInClientTab === true });
}

/** The port: every toast on the loader's toaster, the one the client's own notifications use. */
export function notificationsPort(from: ToastSources, log: Logger): NotificationsPort {
  return { toast: (toast) => show(from, toast, log), log };
}
