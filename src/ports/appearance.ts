// How the client looks beyond its own defaults: whether a theme is on in its main window, and
// whether the user asked for less motion.
import type { AppearancePort, PlaceAnswer } from "@deck-shelves/core";
import type { Client } from "../client/client";

type Readers = Pick<Client, "theme" | "motion">;
type Answer = boolean | undefined;
type Subscribe = (listener: (now: Answer) => void) => () => void;

/** The answer a reader last told, for as long as somebody listens to it. The client is read when
 *  nobody does, and for as long as it does not know. */
function answerOf(read: () => Answer, subscribe: Subscribe): PlaceAnswer {
  const listening = new Set<() => void>();
  let last: Answer;
  return {
    current: () => (listening.size > 0 ? (last ?? read()) : read()),
    subscribe(listener) {
      const stop = subscribe((now) => {
        last = now;
        listener();
      });
      if (listening.size === 0) last = read();
      listening.add(stop);
      return () => {
        listening.delete(stop);
        stop();
      };
    },
  };
}

export function appearancePort({ theme, motion }: Readers): AppearancePort {
  return {
    theme: answerOf(theme.present, theme.subscribe),
    reducedMotion: answerOf(motion.reduced, motion.subscribe),
  };
}
