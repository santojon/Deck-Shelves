// The column's own gestures, while the user keeps the defaults for them: the D-pad right twice on
// the main column's rightmost control opens it, and the D-pad left where it moves nothing in the
// column closes it. The client sends each press to the focused element, and it goes up the page.
import type { BindingAction } from "@deck-shelves/core/integrations";
import { focusedIn } from "../../client/focus";
import { numberOf } from "../../client/values";
import { memberOf } from "../shape";

/** The client's numbers for the buttons the column hears, from the loader's table. */
export interface PadCodes {
  readonly left?: number;
  readonly right?: number;
  readonly cancel?: number;
}

export const PRESS = "vgp_onbuttondown";

/** The two column actions whose controller defaults the gestures stand for; another combination
 *  saved is the core's to hear. */
export type Gesture = Extract<BindingAction, "navSidecarOpen" | "navSidecarClose">;

// How near the main column's right edge a control counts as its rightmost, and how long after a
// press the focus is read again, once the navigation has moved it or not.
const EDGE = 40;
export const SETTLE_MS = 80;

export function padCodes(table: unknown): PadCodes {
  const code = (name: string) => numberOf(memberOf(table, name));
  return { left: code("DIR_LEFT"), right: code("DIR_RIGHT"), cancel: code("CANCEL") };
}

export const buttonOf = (event: Event): number | undefined =>
  numberOf(memberOf(memberOf(event, "detail"), "button"));

// A slider takes the D-pad's left and right for itself.
const isSlider = (element: Element) =>
  element.closest('[role="slider"], [class*="slider" i]') !== null;

// Where the focus sits, as a place on the page: a press that moved nothing leaves it the same.
function placeOf(element: Element | undefined): string {
  const box = element?.getBoundingClientRect();
  return box ? `${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.width)}` : "";
}

function atRightEdge(main: Element, focused: Element | undefined): focused is Element {
  if (!focused || !main.contains(focused) || isSlider(focused)) return false;
  return main.getBoundingClientRect().right - focused.getBoundingClientRect().right <= EDGE;
}

interface Pressing {
  /** The rightmost control the first press landed on. */
  landed?: Element;
  timer?: ReturnType<typeof setTimeout>;
}

// The second press on the same control opens the column, once it has moved the focus nowhere.
function secondPress(main: Element, pressing: Pressing, open: () => void): void {
  const page = main.ownerDocument;
  const before = placeOf(focusedIn(page));
  pressing.landed = undefined;
  clearTimeout(pressing.timer);
  pressing.timer = setTimeout(() => {
    if (placeOf(focusedIn(page)) === before) open();
  }, SETTLE_MS);
}

function rightPress(main: Element, pressing: Pressing, open: () => void): void {
  const focused = focusedIn(main.ownerDocument);
  if (!atRightEdge(main, focused)) pressing.landed = undefined;
  else if (pressing.landed !== focused) pressing.landed = focused;
  else secondPress(main, pressing, open);
}

/** Hears the main column for the gesture that opens the column; the answer stops it. */
export function openGesture(
  main: HTMLElement,
  codes: PadCodes,
  open: () => void,
  allowed: () => boolean,
): () => void {
  const pressing: Pressing = {};
  const pressed = (event: Event) => {
    if (buttonOf(event) === codes.right && allowed()) rightPress(main, pressing, open);
  };
  main.addEventListener(PRESS, pressed);
  return () => {
    clearTimeout(pressing.timer);
    main.removeEventListener(PRESS, pressed);
  };
}

/** Whether a left press inside the column closes it: the focus left it, or stayed off a slider. */
export function leftPressCloses(column: Element, before: Element, after: Element | undefined) {
  if (!after || !column.contains(after)) return true;
  return after === before && !isSlider(before);
}
