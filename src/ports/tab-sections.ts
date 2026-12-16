// The Tab sections port over the client's own Quick Access tabs: the steam package places the
// plugin's sections there, and the core keeps them. Its answers become the contract's reasons.
import type { Logger, QamAnchorReason } from "@deck-shelves/core";
import { tabSectionsOver } from "@deck-shelves/core/presentation";
import {
  type ClientPlaces,
  createQuickAccessSections,
  type QuickAccessSectionMiss,
} from "@open-gaming-tools/steam";
import React from "react";

const REASONS: Readonly<Record<QuickAccessSectionMiss, QamAnchorReason>> = {
  "not-read": "pending",
  gone: "pending",
  "not-mounted": "pending",
  unverified: "unsupported",
  "not-in-strip": "unsupported",
  "not-found": "not-found",
  "no-level-control": "not-found",
  lost: "not-found",
};

// The client's Notifications tab keeps only the client's own entries.
const LEFT_OUT: ReadonlySet<string> = new Set(["notifications"]);

export interface TabSectionsFrom {
  readonly places: ClientPlaces;
  /** Makes a React root of the client's in an element. */
  readonly root: (element: Element) => unknown;
  readonly log: Logger;
}

export function tabSectionsPort(from: TabSectionsFrom) {
  const client = createQuickAccessSections({ places: from.places, react: React, root: from.root });
  const over = tabSectionsOver(
    {
      offer: (tab, anchor) => {
        if (LEFT_OUT.has(tab)) return "unsupported";
        const offer = client.offer(tab, anchor);
        return offer === true ? offer : REASONS[offer];
      },
      subscribe: (listener) => client.subscribe(listener),
      draw: (tab, anchor, node) => client.draw(tab, anchor, node),
    },
    { owner: "Deck Shelves", log: from.log },
  );
  return {
    port: over.port,
    stop() {
      over.stop();
      client.stop();
    },
  };
}
