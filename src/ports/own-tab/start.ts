// When the tab works in the client: in a later task once the activation is known and on, looking
// again for the client's menu for a bounded time while it is not there. Turned off, the tab leaves
// the lists at once; turned on again in the same start, it waits for the next one.
import { endPause, evaluateGuard, PAUSE_HOURS, writeRecord } from "./guard";
import { OWN_KEY, removeOwnEntries } from "./entry";
import { locate } from "./locate";
import { applyFound } from "./patch";
import { reportOnce, type Tab, within } from "./state";

// The first look waits for the client to be idle, at most 2 s; later ones come 1.6 s apart, at
// most 20 of them, within 30 s of the activation.
const FIRST_IDLE_MS = 2000;
const FIRST_MS = 1000;
const RETRY_MS = 1600;
const WINDOW_MS = 30_000;
const ATTEMPTS = 20;

export function cancelTimer(tab: Tab): void {
  const cancel = tab.cancelTimer;
  tab.cancelTimer = undefined;
  cancel?.();
}

function later(tab: Tab, ms: number, run: () => void): void {
  const timer = setTimeout(run, ms);
  tab.cancelTimer = () => clearTimeout(timer);
}

function giveUp(tab: Tab): void {
  tab.phase = "stopped";
  const until = "no tab until the next start";
  reportOnce(tab, "gave-up", "warn", `the client's menu was not found; ${until}`);
}

function located(tab: Tab) {
  const page = tab.o.reach.page();
  return page ? locate(page, tab.o.reach.library, OWN_KEY) : undefined;
}

function retry(tab: Tab): void {
  const last = tab.attempts >= ATTEMPTS || Date.now() + RETRY_MS - tab.startedAt > WINDOW_MS;
  if (last) giveUp(tab);
  else later(tab, RETRY_MS, () => attempt(tab));
}

function attempt(tab: Tab): void {
  tab.cancelTimer = undefined;
  if (!tab.live || tab.phase !== "starting") return;
  if (Date.now() - tab.startedAt > WINDOW_MS) {
    giveUp(tab);
    return;
  }
  tab.attempts += 1;
  const found = within(tab, "locating the menu", () => located(tab));
  if (found) applyFound(tab, found);
  else retry(tab);
}

function scheduleStart(tab: Tab): void {
  tab.startedAt = Date.now();
  if (typeof requestIdleCallback !== "function") {
    later(tab, FIRST_MS, () => attempt(tab));
    return;
  }
  const idle = requestIdleCallback(() => attempt(tab), { timeout: FIRST_IDLE_MS });
  tab.cancelTimer = () => cancelIdleCallback(idle);
}

function begin(tab: Tab, on: boolean): void {
  const paused = evaluateGuard(tab, on);
  if (!on) tab.phase = "quiet";
  else if (paused) pause(tab);
  else {
    tab.phase = "starting";
    scheduleStart(tab);
  }
}

function pause(tab: Tab): void {
  tab.phase = "paused";
  const how = `turn the tab off and on again, or wait ${PAUSE_HOURS} hours`;
  reportOnce(tab, "paused", "warn", `paused after repeated failures; ${how}`);
}

// Out of the lists now, so the client picks the tab it shows from lists without it.
function turnedOff(tab: Tab): void {
  if (tab.phase === "working") removeOwnEntries(tab);
  if (tab.phase !== "starting") return;
  cancelTimer(tab);
  tab.phase = "quiet";
}

// Off and then on again ends a pause, in one start or across starts.
function pauseFollows(tab: Tab, on: boolean): void {
  if (!on) tab.record.o = 1;
  else if (tab.record.o) endPause(tab.record);
  writeRecord(tab);
}

function changed(tab: Tab, on: boolean): void {
  if (!on) turnedOff(tab);
  if (tab.phase === "paused") pauseFollows(tab, on);
}

function firstKnown(tab: Tab, on: boolean): void {
  tab.known = true;
  tab.active = on;
  begin(tab, on);
}

function heard(tab: Tab): void {
  if (!tab.live) return;
  const on = within(tab, "the activation reader", () => tab.o.activation.on() === true);
  if (on === undefined) return;
  if (!tab.known) {
    firstKnown(tab, on);
    return;
  }
  if (on === tab.active) return;
  tab.active = on;
  changed(tab, on);
}

/** Follows the activation; nothing of the client's is read before it is known and on. */
export function listen(tab: Tab): void {
  const subscribe = () =>
    tab.o.activation.subscribe(() => within(tab, "the activation", () => heard(tab)));
  const stop = within(tab, "the activation subscription", subscribe);
  if (typeof stop !== "function") return;
  if (tab.removed) stop();
  else tab.unsubscribe = stop;
}
