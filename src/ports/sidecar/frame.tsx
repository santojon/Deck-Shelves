// The column the edition draws beside the panel: its back control, its tab bar and the open tab's
// content, placed right of the panel's main column up to the edges of the panel's window.
import type { SidecarTab } from "@deck-shelves/core";
import { type ComponentType, type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { focusedIn, take } from "../../client/focus";
import { ChevronLeftIcon } from "../../components/icons";
import { Guard } from "../home/area";
import { memberOf, methodOf } from "../shape";
import type { Shared } from "../shared";
import { buttonOf, type Gesture, leftPressCloses, type PadCodes, SETTLE_MS } from "./gestures";

/** Where the focus was in the column's body: the control a list covered. */
export interface Resume {
  readonly index: number;
  readonly scrollTop: number;
}

export interface Column {
  readonly tabs: Shared<readonly SidecarTab[]>;
  /** The back control's label, in the user's language, as the core put it with the tabs. */
  readonly backLabel: Shared<string | undefined>;
  /** The tab the column is open on, or undefined while it is closed. */
  readonly opened: Shared<{ readonly tab?: string } | undefined>;
  close(): void;
  /** Where the focus goes when the column next mounts. */
  resume: Resume | undefined;
  /** The column's body on screen. */
  body: HTMLElement | undefined;
}

/** The panel window's size and, once read, the width the narrow panel shows. */
export interface Edges {
  readonly width: number;
  readonly height: number;
  readonly narrow?: number;
}

export interface FocusProps {
  readonly className?: string;
  readonly title?: string;
  readonly children?: ReactNode;
  readonly noFocusRing?: boolean;
  readonly onActivate?: () => void;
  readonly onOKButton?: () => void;
  readonly onClick?: () => void;
  readonly onCancelButton?: () => void;
  readonly onButtonDown?: (event: Event) => void;
}

/** What the frame draws with and reads. */
export interface Frame {
  readonly column: Column;
  readonly Focus: ComponentType<FocusProps>;
  readonly codes: PadCodes;
  readonly box: { edges(): Edges | undefined; subscribe(listener: () => void): () => void };
  allowed(gesture: Gesture): boolean;
  readonly log: { warn(message: string, context?: unknown): void };
}

export const FRAME = "deck-shelves-qam-sidecar";
const CONTENT = '[id^="quickaccess_content_"]';
// The panel's main column; one that reads 0 wide for a moment, mid-layout or on a tab switch,
// counts as this wide.
const MAIN_WIDTH = 300;
const LEAST = { width: 280, height: 320 };
// The column is placed again once the client has laid the menu out.
const AGAIN_MS = [60, 240];
// Steam's menu focuses its first row once its tree is ready, so a resume tries again after it.
const START_MS = [90];
const RESUME_MS = [90, 260, 520];
const FIRST = ".Focusable, [tabindex]";

interface Placed {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Right of the main column, up to the window's right and bottom edges. */
export function placeOf(main: Element, edges: Edges): Placed {
  const base = (main.closest(CONTENT) ?? main).getBoundingClientRect();
  const width = main.getBoundingClientRect().width || MAIN_WIDTH;
  const left = edges.narrow ?? Math.round(base.left + width);
  const top = Math.round(base.top);
  return {
    left,
    top,
    width: Math.max(LEAST.width, Math.round(edges.width - left)),
    height: Math.max(LEAST.height, Math.round(edges.height - top)),
  };
}

// Inside a menu the containing block is the menu's box, not the window, so its offset is measured
// back out.
export function put(element: HTMLElement, at: Placed): void {
  Object.assign(element.style, {
    left: `${at.left}px`,
    top: `${at.top}px`,
    width: `${at.width}px`,
    height: `${at.height}px`,
  });
  const box = element.getBoundingClientRect();
  element.style.left = `${at.left - Math.round(box.left - at.left)}px`;
  element.style.top = `${at.top - Math.round(box.top - at.top)}px`;
}

function observeSize(element: Element, run: () => void): () => void {
  if (typeof ResizeObserver !== "function") return () => {};
  const observer = new ResizeObserver(run);
  observer.observe(element);
  return () => observer.disconnect();
}

function placed(frame: Frame, body: HTMLElement, main: Element): () => void {
  const element = body.closest<HTMLElement>(`.${FRAME}`);
  const view = body.ownerDocument.defaultView;
  if (!element || !view) return () => {};
  const size = () => ({ width: view.innerWidth, height: view.innerHeight });
  const run = () => put(element, placeOf(main, frame.box.edges() ?? size()));
  run();
  const timers = AGAIN_MS.map((ms) => setTimeout(run, ms));
  view.addEventListener("resize", run);
  const stops = [observeSize(body.ownerDocument.documentElement, run), frame.box.subscribe(run)];
  return () => {
    for (const timer of timers) clearTimeout(timer);
    view.removeEventListener("resize", run);
    for (const stop of stops) stop();
  };
}

/** Where the focus is in the body, to come back to once a list covered it. */
export function remember(body: HTMLElement | undefined): Resume | undefined {
  const at = body && focusedIn(body.ownerDocument);
  if (!body || !at || !body.contains(at)) return undefined;
  return { index: Array.from(body.querySelectorAll("*")).indexOf(at), scrollTop: body.scrollTop };
}

// The same control by position: the body mounts again with the same sections open.
const targetOf = (body: Element, resume: Resume | undefined) =>
  resume ? body.querySelectorAll("*")[resume.index] : undefined;

function startAt(body: HTMLElement, resume: Resume | undefined): void {
  const target = targetOf(body, resume);
  if (target?.contains(focusedIn(body.ownerDocument) ?? null)) return;
  if (resume) body.scrollTop = resume.scrollTop;
  const first = target ?? body.querySelector(FIRST);
  if (first) take(first);
}

function started(column: Column, body: HTMLElement): () => void {
  const resume = column.resume;
  column.resume = undefined;
  column.body = body;
  const timers = (resume ? RESUME_MS : START_MS).map((ms) =>
    setTimeout(() => startAt(body, resume), ms),
  );
  return () => {
    for (const timer of timers) clearTimeout(timer);
    if (column.body === body) column.body = undefined;
  };
}

// Inside a menu the focus cannot leave the column, so a left press that moves nothing is at its
// left edge; read once the navigation has moved the focus or not.
function leftPress(frame: Frame, body: HTMLElement, later: (run: () => void) => void): void {
  const column = body.closest(`.${FRAME}`);
  const before = focusedIn(body.ownerDocument);
  if (!column || !before || !column.contains(before) || !frame.allowed("navSidecarClose")) return;
  later(() => {
    if (leftPressCloses(column, before, focusedIn(body.ownerDocument))) frame.column.close();
  });
}

// B goes no further than the column, or the loader's menu would go back as well.
function absorbed(event: Event): void {
  for (const one of [event, memberOf(memberOf(event, "detail"), "event")]) {
    methodOf(one, "preventDefault")?.();
    methodOf(one, "stopImmediatePropagation")?.();
  }
}

function useLater() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (run: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(run, SETTLE_MS);
  };
}

function Tabs({ tabs, open }: { tabs: readonly SidecarTab[]; open: SidecarTab | undefined }) {
  return (
    <div className="ds-sidecar-tabs" role="tablist">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className="ds-sidecar-tab"
          role="tab"
          tabIndex={-1}
          aria-selected={tab === open}
          data-active={tab === open ? "1" : undefined}
        >
          {tab.title}
        </div>
      ))}
    </div>
  );
}

/** The column, drawn in the panel's page; `main` is the panel's main column beside it. */
export function ColumnFrame({ frame, main }: { frame: Frame; main: Element }) {
  const { column, Focus, codes } = frame;
  const tabs = useSyncExternalStore(column.tabs.subscribe, column.tabs.current);
  const backLabel = useSyncExternalStore(column.backLabel.subscribe, column.backLabel.current);
  const opened = useSyncExternalStore(column.opened.subscribe, column.opened.current);
  const body = useRef<HTMLDivElement>(null);
  const later = useLater();
  useEffect(() => {
    const element = body.current;
    if (!element) return undefined;
    const stops = [placed(frame, element, main), started(column, element)];
    return () => {
      for (const stop of stops) stop();
    };
  }, [frame, column, main]);
  const open = tabs.find((tab) => tab.id === opened?.tab) ?? tabs[0];
  const back = (event: Event) => {
    absorbed(event);
    column.close();
  };
  const pressed = (event: Event) => {
    const button = buttonOf(event);
    if (button === codes.cancel) back(event);
    else if (button === codes.left && body.current) leftPress(frame, body.current, later);
  };
  const failed = (detail: string) => frame.log.warn("the column's tab failed", { detail });
  return (
    <Focus className={FRAME} noFocusRing onCancelButton={column.close} onButtonDown={pressed}>
      <div className="ds-sidecar-title">
        <Focus
          className="ds-sidecar-back"
          title={backLabel}
          onActivate={column.close}
          onOKButton={column.close}
          onClick={column.close}
        >
          <ChevronLeftIcon size={16} />
        </Focus>
        <Tabs tabs={tabs} open={open} />
      </div>
      <div className="ds-sidecar-body" ref={body}>
        <Guard failed={failed}>{open ? (open.content() as ReactNode) : null}</Guard>
      </div>
    </Focus>
  );
}
