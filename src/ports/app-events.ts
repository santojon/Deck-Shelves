// Apps starting and stopping and the system going to sleep and coming back, from the client's app
// lifecycle. The plugin's page going dark stands for a sleep the client did not announce.
import type { AppEvent, AppEventsPort, Logger } from "@deck-shelves/core";
import type { AppLifecycle, AppLifecycleEvent } from "@open-gaming-tools/steam";
import { listeners } from "../client/notices";

type Page = Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;

type Kind = AppLifecycleEvent["kind"];

const APPS: Partial<Record<Kind, "start" | "stop">> = { "app.start": "start", "app.stop": "stop" };
// Whether each kind of a sleep puts the system to sleep.
const SLEEPS: Partial<Record<Kind, boolean>> = { suspend: true, resume: false };

function appEventOf(event: AppLifecycleEvent): AppEvent | undefined {
  const kind = APPS[event.kind];
  return kind && event.appId !== undefined ? { kind, at: event.at, appId: event.appId } : undefined;
}

/** The port over the client's app lifecycle and the plugin's own page, and what stops it. */
export function appEventsPort(lifecycle: AppLifecycle, page: Page, log: Logger) {
  const heard = listeners<AppEvent>(log);
  // A sleep can come from the client and from the page: only a change is told.
  let asleep = false;
  const sleeps = (now: boolean, at: number) => {
    if (now === asleep) return;
    asleep = now;
    heard.tell({ kind: now ? "suspend" : "resume", at });
  };
  const unheard = lifecycle.subscribe((event) => {
    const sleep = SLEEPS[event.kind];
    if (sleep !== undefined) sleeps(sleep, event.at);
    const app = appEventOf(event);
    if (app) heard.tell(app);
  });
  const seen = () => sleeps(page.hidden, Date.now());
  page.addEventListener("visibilitychange", seen);
  const port: AppEventsPort = { subscribe: (listener) => heard.add(listener) };
  return {
    port,
    stop() {
      unheard();
      page.removeEventListener("visibilitychange", seen);
    },
  };
}
