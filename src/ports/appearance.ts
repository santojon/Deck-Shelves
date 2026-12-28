// How the client looks beyond its own defaults: whether a theme is on in its main window, and
// whether the user asked for less motion.
import type { AppearancePort } from "@deck-shelves/core";
import type { Client } from "../client/client";

type Readers = Pick<Client, "theme" | "motion">;

/** Each answer is the client's reader's own, read at each ask: unknown stays unknown. */
export function appearancePort({ theme, motion }: Readers): AppearancePort {
  return {
    theme: {
      current: () => theme.present(),
      subscribe: (listener) => theme.subscribe(() => listener()),
    },
    reducedMotion: {
      current: () => motion.reduced(),
      subscribe: (listener) => motion.subscribe(() => listener()),
    },
  };
}
