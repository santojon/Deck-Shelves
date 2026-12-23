// Whether the client lies over its Home while the Home keeps its own focus: a side menu, the Quick
// Access menu or another of the client's windows has the input, and the Home's page still has the
// card it had. A dialog in the Home's own page takes that focus, and the card's look goes with it.
import type { Logger } from "@deck-shelves/core";
import type { MainWindow } from "@open-gaming-tools/steam";
import { listeners } from "../../client/notices";
import { menuOpen } from "../../client/windows";

/** Whether the Home that holds the element is covered now; never while it is not on the Home. */
export function coveredNow(main: MainWindow, home: Element | undefined): boolean {
  const page = home?.ownerDocument;
  return !!page && (page.hasFocus() === false || menuOpen(main));
}

/** The answer and its changes, told only when it differs from the one looked at last. */
export function homeCover(now: () => boolean, log: Logger) {
  const told = listeners<void>(log);
  let last = false;
  return {
    reading: {
      current: now,
      subscribe: (listener: () => void) => told.add(listener),
    },
    /** Looks again, at a change of the input or of the Home. */
    look(): void {
      const seen = now();
      if (seen === last) return;
      last = seen;
      told.tell();
    },
  };
}

export type HomeCover = ReturnType<typeof homeCover>;
