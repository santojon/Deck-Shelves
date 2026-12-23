// Errors the client throws when the row was given games before its library could draw them, or
// when a render of the row loops: five of them within ten seconds turn the row off.
import { memberOf, methodOf } from "../shape";

const THRESHOLD = 5;
const WINDOW_MS = 10_000;
const DETAIL_MAX = 160;
const KINDS = ["error", "unhandledrejection"];
const SIGNS = [
  "SystemCollectionIdToName",
  "recentAppsCollection",
  "Minified React error #301",
  "Maximum update depth",
];

// The stack names the client's collection getter; the message alone is too common to go by.
function isRowCrash(text: string): boolean {
  if (text.includes("Cannot read properties of undefined") && text.includes("values")) return true;
  return SIGNS.some((sign) => text.includes(sign));
}

// An error event carries the error; a rejection carries its reason, an error or a plain value.
function textOf(event: unknown): string {
  const error = memberOf(event, "error");
  const reason = memberOf(event, "reason");
  const said = [error, event, reason].map((from) => memberOf(from, "message"));
  const message = said.find(Boolean) ?? reason;
  if (!message) return "";
  const stack = memberOf(error, "stack") ?? memberOf(reason, "stack") ?? "";
  return `${String(message)}\n${String(stack)}`;
}

interface Seen {
  count: number;
  since: number;
}

// The crashes within one window, counted from its first.
function counted(seen: Seen, now: number): number {
  if (now - seen.since > WINDOW_MS) Object.assign(seen, { count: 0, since: now });
  seen.count += 1;
  return seen.count;
}

/** Hears the client's uncaught errors on `scope` until the answer is called. */
export function crashTrap(scope: object, crashed: (detail: string) => void): () => void {
  const seen: Seen = { count: 0, since: Number.NEGATIVE_INFINITY };
  const heard = (event: unknown) => {
    const text = textOf(event);
    if (!isRowCrash(text)) return;
    if (counted(seen, Date.now()) === THRESHOLD) crashed(text.slice(0, DETAIL_MAX));
  };
  for (const kind of KINDS) methodOf(scope, "addEventListener")?.(kind, heard, true);
  return () => {
    for (const kind of KINDS) methodOf(scope, "removeEventListener")?.(kind, heard, true);
  };
}
