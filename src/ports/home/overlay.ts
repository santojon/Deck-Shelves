// The one overlay over the Home, for the core's search, shelf nav and screensaver: the Home under it
// gets no press of the pad, and B closes it. One that any input closes spends that input and covers
// any page in front; one that lets input through touches nothing.
import type {
  HomeOverlay,
  HomeOverlayOptions,
  Logger,
  OverlayClosed,
  OverlayFocus,
} from "@deck-shelves/core";
import { focusedIn, take } from "../../client/focus";
import { numberOf } from "../../client/values";
import { guarded, isObject, memberOf, methodOf } from "../shape";
import type { Cover } from "./area";
import type { HomeFocus } from "./focus";

/** The client's numbers for the pad's own buttons, and the one for B. */
export interface Buttons {
  readonly own: ReadonlySet<number>;
  readonly cancel: number | undefined;
}

/** What an overlay needs of the Home it covers. */
export interface Stage {
  /** The Home's page, while the Home is in front and the loader draws the area on it; with
   *  `anywhere`, the page in front while the loader draws its component at all. */
  page(anywhere: boolean): Document | undefined;
  /** The Home's own box, which holds what lies under the overlay. */
  box(): Element | undefined;
  /** Draws a cover through the loader's component; undefined draws none. */
  cover(shown: Cover | undefined): void;
  readonly buttons: Buttons;
  readonly focus: Pick<HomeFocus, "ask" | "back">;
}

interface Open {
  readonly options: HomeOverlayOptions;
  /** It covers whichever page is in front, not only the Home. */
  readonly anywhere: boolean;
  readonly view: Window;
  readonly host: HTMLElement;
  /** The element that had the focus when the overlay opened. */
  readonly prior: Element | undefined;
  /** How far the page was scrolled then. */
  readonly scrolled: { readonly top: number; readonly left: number };
  /** The element of the overlay that last had the focus. */
  inside: Element | undefined;
  /** The frame the page's scroll is looked at again in. */
  frame: number | undefined;
  /** What listens while it is open. */
  readonly heard: (() => void)[];
}

interface Layer {
  readonly stage: Stage;
  readonly log: Logger;
  now: Open | undefined;
  /** Ends the wait for the release of a press that closed an overlay. */
  spent: (() => void) | undefined;
}

type Heard = (event: Event) => void;

const HOST_ID = "deck-shelves-home-overlay";
// The names of the pad's buttons in the table of button codes. A press of any other button, as the
// ones that open the client's own menus, is never taken from the client.
const OWN = [
  "OK",
  "CANCEL",
  "SECONDARY",
  "OPTIONS",
  "DIR_UP",
  "DIR_DOWN",
  "DIR_LEFT",
  "DIR_RIGHT",
  "BUMPER_LEFT",
  "BUMPER_RIGHT",
  "TRIGGER_LEFT",
  "TRIGGER_RIGHT",
  "SELECT",
  "START",
  "LSTICK_CLICK",
  "RSTICK_CLICK",
];
const DOWN = "vgp_onbuttondown";
const UP = "vgp_onbuttonup";
const CANCEL = "vgp_oncancel";
const DIRECTION = "vgp_ondirection";
// What the client sends the focused element for the pad: a press and its release, and what it
// makes of a press.
const PAD = [DOWN, UP, DIRECTION, "vgp_onok", CANCEL, "vgp_onmenubutton"];
const INPUT = [...PAD.filter((name) => name !== UP), "keydown", "pointerdown", "wheel"];

/** The pad's buttons as the table of button codes numbers them. */
export function buttonsOf(codes: unknown): Buttons {
  const code = (name: string) => numberOf(memberOf(codes, name));
  return { own: new Set(OWN.flatMap((name) => code(name) ?? [])), cancel: code("CANCEL") };
}

// Not `instanceof`: the Home's elements belong to another window.
const isElement = (value: unknown): value is Element =>
  isObject(value) && memberOf(value, "nodeType") === 1;

const detailOf = (event: Event) => memberOf(event, "detail");
const buttonOf = (event: Event) => numberOf(memberOf(detailOf(event), "button"));

// A press or a release counts only for the pad's own buttons; what the client makes of a press
// always does.
function acts(l: Layer, event: Event): boolean {
  if (event.type !== DOWN && event.type !== UP) return true;
  const button = buttonOf(event);
  return button !== undefined && l.stage.buttons.own.has(button);
}

function isBack(l: Layer, event: Event): boolean {
  if (event.type === CANCEL) return true;
  const { cancel } = l.stage.buttons;
  return event.type === DOWN && cancel !== undefined && buttonOf(event) === cancel;
}

/** The event and the one the client wraps in it: neither goes on to anything else. */
export function swallow(event: Event): void {
  event.preventDefault();
  event.stopImmediatePropagation();
  const inner = memberOf(detailOf(event), "event");
  methodOf(inner, "preventDefault")?.();
  methodOf(inner, "stopPropagation")?.();
}

// A listener runs inside the client's own dispatch, where it must not throw. Never passive: a
// window's wheel listener is passive unless told, and could then stop nothing.
function hear(l: Layer, on: EventTarget, names: readonly string[], run: Heard, capture = true) {
  const heard: Heard = (event) =>
    void guarded(l.log, "an overlay's listener failed", () => run(event));
  for (const name of names) on.addEventListener(name, heard, { capture, passive: false });
  return () => {
    for (const name of names) on.removeEventListener(name, heard, capture);
  };
}

function unspent(l: Layer): void {
  l.spent?.();
  l.spent = undefined;
}

// What follows a press already taken, up to its release: the client may still make something of
// it. A press that starts ends the wait and is left alone.
function rest(l: Layer, event: Event): void {
  const fresh = event.type === DOWN && memberOf(detailOf(event), "is_repeat") !== true;
  if (!fresh && acts(l, event)) swallow(event);
  if (fresh || event.type === UP) unspent(l);
}

// Takes an event from the Home; of a press of the pad, the rest of it too.
function spend(l: Layer, view: Window, event: Event): void {
  swallow(event);
  unspent(l);
  if (PAD.includes(event.type)) l.spent = hear(l, view, PAD, (next) => rest(l, next));
}

// Whether the event is aimed at the Home under the overlay, whose own element lies outside it.
function under(l: Layer, event: Event): boolean {
  const to = event.target;
  return isElement(to) && l.stage.box()?.contains(to) === true;
}

function end(l: Layer, o: Open): boolean {
  if (l.now !== o) return false;
  l.now = undefined;
  for (const stop of o.heard.splice(0)) stop();
  if (o.frame !== undefined) o.view.cancelAnimationFrame(o.frame);
  l.stage.cover(undefined);
  // Out of the page at once: what it drew can take no focus back while React lets it go.
  o.host.remove();
  return true;
}

const holds = (o: Open) => o.options.passInput !== true;

// Whatever hears the close runs the plugin's own code, which must not throw into the client.
const tell = (l: Layer, o: Open, reason: OverlayClosed) =>
  void guarded(l.log, "the overlay's close was not heard", () => o.options.closed?.(reason));

/** Closes an overlay by itself and says why; the focus goes back where it was. */
function shut(l: Layer, o: Open, reason: OverlayClosed): void {
  if (!end(l, o)) return;
  if (holds(o) && reason !== "left") l.stage.focus.back(o.prior);
  tell(l, o, reason);
}

// Closed by the plugin: the focus goes where it says, or back where it was.
function close(l: Layer, o: Open, focus: OverlayFocus | undefined): void {
  if (!end(l, o)) return;
  if (focus) l.stage.focus.ask(focus);
  else if (holds(o)) l.stage.focus.back(o.prior);
}

// A press aimed at the Home under an overlay that holds the focus: B closes the overlay, and
// nothing reaches the Home.
function aimed(l: Layer, o: Open, event: Event): void {
  if (!under(l, event) || !acts(l, event)) return;
  const closes = isBack(l, event);
  if (closes) spend(l, o.view, event);
  else swallow(event);
  if (closes) shut(l, o, "back");
}

// What the overlay's own content left unhandled: B closes it, and a direction goes no further.
function unhandled(l: Layer, o: Open, event: Event): void {
  if (isBack(l, event)) {
    spend(l, o.view, event);
    shut(l, o, "back");
  } else if (event.type === DIRECTION) swallow(event);
}

function unscroll(o: Open): void {
  const page = o.host.ownerDocument.documentElement;
  if (page.scrollTop !== o.scrolled.top) page.scrollTop = o.scrolled.top;
  if (page.scrollLeft !== o.scrolled.left) page.scrollLeft = o.scrolled.left;
}

// The navigation scrolls the page to what takes the focus, even to what lies over the page: the
// page goes back where it was, now and once the scroll under way is done.
function steady(o: Open): void {
  unscroll(o);
  if (o.frame !== undefined) return;
  o.frame = o.view.requestAnimationFrame(() => {
    o.frame = undefined;
    unscroll(o);
  });
}

function refocus(inside: Element): void {
  if (!take(inside)) methodOf(inside, "focus")?.();
}

// The focus stays in the overlay: when it lands on the Home under it, it goes back to the element
// of the overlay that had it.
function kept(l: Layer, o: Open, event: Event): void {
  const to = event.target;
  const inside = isElement(to) && o.host.contains(to);
  if (inside) o.inside = to;
  if (inside) steady(o);
  else if (o.inside?.isConnected && under(l, event)) refocus(o.inside);
}

function dismissed(l: Layer, o: Open, event: Event): void {
  if (acts(l, event)) spend(l, o.view, event);
  shut(l, o, "input");
}

// On the window before anything of the Home hears; at the overlay's own edge after its content.
function hold(l: Layer, o: Open): void {
  o.heard.push(
    hear(l, o.view, ["focusin"], (event) => kept(l, o, event)),
    hear(l, o.view, PAD, (event) => aimed(l, o, event)),
    hear(l, o.host, [CANCEL, DOWN, DIRECTION], (event) => unhandled(l, o, event), false),
  );
}

function wire(l: Layer, o: Open): void {
  if (!holds(o)) return;
  if (o.options.dismissOnInput !== true) hold(l, o);
  else o.heard.push(hear(l, o.view, INPUT, (event) => dismissed(l, o, event)));
}

// A host left by a copy that ended without closing its overlay would cover the Home for good.
function hostIn(page: Document): HTMLElement {
  for (const left of Array.from(page.querySelectorAll(`#${HOST_ID}`))) left.remove();
  const host = page.createElement("div");
  host.id = HOST_ID;
  // No box of its own: what it holds lays itself out over the page.
  host.style.display = "contents";
  return page.body.appendChild(host);
}

// One taking the place of another starts from where the focus was before the first.
const priorOf = (earlier: Open | undefined, page: Document): Element | undefined =>
  earlier && holds(earlier) ? earlier.prior : focusedIn(page);

// Only one that any input closes needs no Home under it: it holds nothing of the page.
const anywhere = (options: HomeOverlayOptions) =>
  options.dismissOnInput === true && options.passInput !== true;

function openOn(l: Layer, options: HomeOverlayOptions): HomeOverlay | undefined {
  const view = l.stage.page(anywhere(options))?.defaultView;
  if (!view) return undefined;
  const page = view.document;
  const earlier = l.now;
  const prior = priorOf(earlier, page);
  if (earlier) end(l, earlier);
  const { scrollTop: top, scrollLeft: left } = page.documentElement;
  const o: Open = {
    options,
    anywhere: anywhere(options),
    view,
    host: hostIn(page),
    prior,
    scrolled: { top, left },
    inside: undefined,
    frame: undefined,
    heard: [],
  };
  l.now = o;
  wire(l, o);
  l.stage.cover({ into: o.host, content: options.content, failed: () => shut(l, o, "failed") });
  // The one whose place was taken hears it with the new one there: it may open another.
  if (earlier) tell(l, earlier, "taken");
  return { close: (focus) => close(l, o, focus) };
}

/** The overlays of one Home binding, one open at a time. */
export function homeOverlays(stage: Stage, log: Logger) {
  const l: Layer = { stage, log, now: undefined, spent: undefined };
  return {
    /** Opens an overlay in place of the one open; none where it cannot cover the page. */
    open: (options: HomeOverlayOptions) =>
      guarded(log, "the overlay was not opened", () => openOn(l, options)),
    /** Whether an overlay is open that holds the focus. */
    holding: () => l.now !== undefined && holds(l.now),
    /** The Home is leaving: an overlay over it closes, and the focus is left alone. */
    left(): void {
      if (l.now && !l.now.anywhere) shut(l, l.now, "left");
    },
    /** Nothing can carry an overlay any more: any one open closes. */
    gone(): void {
      if (l.now) shut(l, l.now, "left");
    },
    stop(): void {
      if (l.now) end(l, l.now);
      unspent(l);
    },
  };
}

export type HomeOverlays = ReturnType<typeof homeOverlays>;
