// The core's tabs in a column beside the Quick Access panel, in the room the panel's window keeps
// there: the room opens right after the user's press, and closing the column gives it back.
import type { Logger, SidecarPort, SidecarTab } from "@deck-shelves/core";
import { keepsDefaultButton } from "@deck-shelves/core/integrations";
import {
  type ClientPlaces,
  type QuickAccessSpace,
  type SpaceOpening,
  createQuickAccessSpace,
} from "@open-gaming-tools/steam";
import type { HostUiPort, ShColumnArea, ShColumnSpace } from "@shelveslabs/ui";
import { useEffect, useSyncExternalStore } from "react";
import { focusedIn, take } from "../../client/focus";
import { memberOf } from "../shape";
import { shared } from "../shared";
import { COLUMN_RULE, type Column, ColumnView, type Opened, ROOT, type View } from "./column";
import { type Gesture, openGesture, padCodes } from "./gestures";
import { LIST_RULE, listInPanel } from "./lists";

type Settings = Readonly<Record<string, unknown>>;
type MenuCall = (menu: unknown, target?: unknown) => unknown;

export interface SidecarOptions {
  /** The UI port the column draws with, as it is now. */
  readonly ui: () => HostUiPort;
  /** The table of the pad's buttons the UI port holds now. */
  readonly codes: () => unknown;
  readonly places: ClientPlaces;
  /** Whether the panel is on screen. */
  readonly shown: () => boolean;
  /** The client's own menu call, for the lists asked outside the column. */
  readonly clientMenu: () => MenuCall | undefined;
  readonly log: Logger;
  /** The room beside the panel; by default the client's, over the places reader. */
  readonly space?: QuickAccessSpace;
}

const RULES = `${COLUMN_RULE}\n${LIST_RULE}`;

// How soon after a list goes the client turns the panel narrow again.
const NARROWS_WITHIN_MS = 1000;

// An element of the open column; not `instanceof`, the panel's page is another window's.
const inColumn = (target: unknown): target is Element =>
  typeof memberOf(target, "closest") === "function" &&
  (target as Element).closest(`.${ROOT}`) !== null;

// The client gives the focus back as a list closes; where it left the column, it goes back to the
// control that asked for the list.
function backTo(anchor: Element): void {
  const column = anchor.closest(`.${ROOT}`);
  const at = focusedIn(anchor.ownerDocument);
  if (column && anchor.isConnected && !(at && column.contains(at))) take(anchor);
}

export function sidecar(o: SidecarOptions) {
  const space = o.space ?? createQuickAccessSpace({ places: o.places });
  const column: Column = {
    tabs: shared<readonly SidecarTab[]>([]),
    backLabel: shared<string | undefined>(undefined),
    opened: shared<Opened | undefined>(undefined),
    close() {
      const now = column.opened.current();
      column.opened.set(undefined);
      now?.undo();
    },
  };
  // The settings, once the core has them: the gestures follow the user's combinations.
  let settings: () => Settings | undefined = () => undefined;
  const allowed = (gesture: Gesture) => keepsDefaultButton(settings() ?? {}, gesture);
  // The list shown from the column, if any.
  let hideList: (() => void) | undefined;
  // The client turns the panel narrow as a list of its menu goes, which ends the room: the room is
  // asked for once more, and the column keeps its place, its scroll and the focus in between.
  const held = { area: null as ShColumnArea | null, again: false, asking: false };
  const room: ShColumnSpace = {
    area() {
      const now = space.area();
      if (now) held.area = now;
      return now ?? (held.asking ? held.area : null);
    },
    subscribe: (listener) => space.subscribe(listener),
  };

  function askAgain(now: Opened): void {
    held.again = false;
    held.asking = true;
    const answer = space.open();
    if (answer.ok) column.opened.set({ ...now, undo: answer.undo });
    else column.close();
  }

  // The client ends the room on its own: the panel closed, turned narrow or shows another tab.
  function ended(): void {
    const now = column.opened.current();
    if (held.again && now && o.shown()) askAgain(now);
    else column.close();
  }

  const stopSpace = space.subscribe(() => {
    if (space.area()) held.asking = false;
    if (space.state() === "closed") ended();
  });

  function opened(tab: string | undefined, undo: () => void): void {
    if (space.state() !== "closed") column.opened.set({ tab, undo });
  }

  // A panel whose box was not read yet is read once, and the room asked for again.
  function refused(tab: string | undefined, reason: string, again: boolean): void {
    if (reason === "not-found" && !again)
      void o.places.read().then(() => openOn(tab, true), () => undefined);
    else o.log.warn("the room beside the panel did not open", { reason });
  }

  function answered(tab: string | undefined, answer: SpaceOpening, again: boolean): void {
    if (answer.ok) opened(tab, answer.undo);
    else refused(tab, answer.reason, again);
  }

  function openOn(tab?: string, again = false): void {
    if (!o.shown()) return;
    const now = column.opened.current();
    if (now) column.opened.set({ ...now, tab });
    else answered(tab, space.open(), again);
  }

  function listed(anchor: Element) {
    hideList = undefined;
    held.again = true;
    const page = anchor.ownerDocument.defaultView;
    page?.setTimeout(() => backTo(anchor), 0);
    page?.setTimeout(() => {
      held.again = false;
    }, NARROWS_WITHIN_MS);
  }

  function openMenu(menu: unknown, target?: unknown): unknown {
    if (inColumn(target)) {
      hideList = listInPanel(menu, target, () => listed(target));
      if (hideList) return undefined;
    }
    return o.clientMenu()?.(menu, target);
  }

  const port: SidecarPort = {
    tabs(next, given) {
      column.tabs.set(next);
      column.backLabel.set(given?.backLabel);
      return () => {
        if (column.tabs.current() === next) column.tabs.set([]);
      };
    },
    open: (tab) => openOn(tab),
    close: () => column.close(),
    subscribeOpen(listener) {
      let open = column.opened.current() !== undefined;
      return column.opened.subscribe(() => {
        const now = column.opened.current() !== undefined;
        if (now === open) return;
        open = now;
        listener(now);
      });
    },
  };

  const view: View = {
    column,
    space: room,
    ui: o.ui,
    leftCloses: () => allowed("navSidecarClose"),
    log: o.log,
  };
  const isOpen = () => column.opened.current() !== undefined;

  /** Drawn after the panel in each body; only the body on screen opens and draws the column. */
  function Beside({ anchor, shown }: { readonly anchor: HTMLElement; readonly shown: boolean }) {
    const open = useSyncExternalStore(column.opened.subscribe, isOpen);
    useEffect(
      () =>
        shown
          ? openGesture(anchor, padCodes(o.codes()), openOn, () => allowed("navSidecarOpen"))
          : undefined,
      [anchor, shown],
    );
    // The panel leaving the screen takes the column with it.
    useEffect(() => (shown && open ? () => column.close() : undefined), [shown, open]);
    return (
      <>
        <style>{RULES}</style>
        {shown && open ? <ColumnView view={view} page={anchor.ownerDocument} /> : null}
      </>
    );
  }

  return {
    port,
    Beside,
    /** The menu call of the UI port: a list asked from the column opens in the panel. */
    openMenu,
    /** Reads the settings from now on, for the gestures. */
    follow(read: () => Settings | undefined) {
      settings = read;
    },
    stop() {
      stopSpace();
      hideList?.();
      column.close();
    },
  };
}
