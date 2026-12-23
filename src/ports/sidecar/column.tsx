// The column the edition draws in the room beside the panel: the UI library's column and side
// panel frame, with the core's tabs in its bar and the open tab's content in its body.
import type { SidecarTab } from "@deck-shelves/core";
import {
  type HostUiPort,
  type ShColumnSpace,
  type ShContextValue,
  type ShDirection,
  ShContextBridge,
  ShSidecarColumn,
  ShSidecarPanel,
  ShSidecarTabs,
} from "@shelveslabs/ui";
import { type ReactNode, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { focusedIn, take } from "../../client/focus";
import { Guard } from "../home/area";
import type { Shared } from "../shared";

/** The tab the column is open on, and the call that gives the room back. */
export interface Opened {
  readonly tab?: string;
  readonly undo: () => void;
}

export interface Column {
  readonly tabs: Shared<readonly SidecarTab[]>;
  /** The back control's label, in the user's language, as the core put it with the tabs. */
  readonly backLabel: Shared<string | undefined>;
  /** Where the column is open, or undefined while it is closed. */
  readonly opened: Shared<Opened | undefined>;
  close(): void;
}

/** What the column draws with. */
export interface View {
  readonly column: Column;
  readonly space: ShColumnSpace;
  readonly ui: () => HostUiPort;
  /** Whether a left press out of the column closes it, as the user keeps its default. */
  readonly leftCloses: () => boolean;
  readonly log: { warn(message: string, context?: unknown): void };
}

/** The column's root, inside the room: the lists asked from it open in the panel. */
export const ROOT = "ds-sidecar-root";
// The core's own root id, so the theme it puts in the panel reaches the column too.
const PLUGIN_ID = "io.github.shelveslabs.deck-shelves";
// The first control of the body, where the focus goes when the column opens.
const FIRST = ".Focusable, [tabindex]";

function takeFirst(body: Element): boolean {
  const first = body.querySelector(FIRST);
  return first !== null && take(first);
}

// The focus goes to the body's first control once the content has drawn one.
function enterBody(body: HTMLElement): () => void {
  if (takeFirst(body)) return () => {};
  const Observer = body.ownerDocument.defaultView?.MutationObserver;
  if (!Observer) return () => {};
  const later = new Observer(() => {
    if (takeFirst(body)) later.disconnect();
  });
  later.observe(body, { childList: true, subtree: true });
  return () => later.disconnect();
}

function Body({ tab, log }: { tab: SidecarTab | undefined; log: View["log"] }) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => (body.current ? enterBody(body.current) : undefined), []);
  const failed = (detail: string) => log.warn("the column's tab failed", { detail });
  return (
    <div ref={body}>
      <Guard failed={failed}>{tab ? (tab.content() as ReactNode) : null}</Guard>
    </div>
  );
}

const LEFT: readonly ShDirection[] = ["left"];
const NONE: readonly ShDirection[] = [];

// Leaving by the edge takes the focus back where the column was opened from, as B does: the
// client's own move would leave it on the tab strip.
function useLeave(column: Column, page: Document): () => void {
  const from = useRef(focusedIn(page));
  return () => {
    const back = from.current;
    column.close();
    if (back?.isConnected) take(back);
  };
}

/** The column, drawn in the room while it is open. It draws in place, inside the panel's page:
 *  the client's navigation hears the D-pad only on elements inside the panel's own. */
export function ColumnView({ view, page }: { view: View; page: Document }) {
  const { column } = view;
  const leave = useLeave(column, page);
  const tabs = useSyncExternalStore(column.tabs.subscribe, column.tabs.current);
  const backLabel = useSyncExternalStore(column.backLabel.subscribe, column.backLabel.current);
  const opened = useSyncExternalStore(column.opened.subscribe, column.opened.current);
  const ui = view.ui();
  const context = useMemo<ShContextValue>(
    () => ({ pluginId: PLUGIN_ID, ui, input: "gamepad" }),
    [ui],
  );
  const open = tabs.find((tab) => tab.id === opened?.tab) ?? tabs[0];
  const choose = (id: string) => opened && column.opened.set({ ...opened, tab: id });
  const bar = tabs.map((tab) => ({ id: tab.id, label: tab.title }));
  return (
    <ShContextBridge value={context}>
      <ShSidecarColumn
        space={view.space}
        label={open?.title ?? ""}
        onClose={column.close}
        exits={view.leftCloses() ? LEFT : NONE}
        onLeave={leave}
        focusIn={false}
        className={ROOT}
      >
        <ShSidecarPanel
          inset
          tabs={
            <ShSidecarTabs
              tabs={bar}
              active={open?.id ?? ""}
              onChange={choose}
              onBack={column.close}
              backLabel={backLabel ?? ""}
            />
          }
        >
          <Body key={open?.id} tab={open} log={view.log} />
        </ShSidecarPanel>
      </ShSidecarColumn>
    </ShContextBridge>
  );
}
